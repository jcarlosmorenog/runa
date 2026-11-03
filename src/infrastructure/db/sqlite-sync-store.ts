import { and, eq, getTableColumns, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import type {
  Clock,
  LocalDataEraser,
  OutboxBatch,
  Query,
  SyncInbox,
  SyncOutbox,
} from '@/domain/ports';
import { type SyncEntity, type SyncRecord, inApplyOrder, remoteWins } from '@/domain/sync';

import type { ChangeFeed } from './change-feed';
import type { RunaDatabase } from './database';
import {
  accounts,
  appSettings,
  assetTerms,
  categories,
  changeLog,
  creditCardTerms,
  fxRates,
  investmentTerms,
  loanTerms,
  postings,
  schedules,
  transactions,
} from './schema';

type Row = Record<string, unknown>;
type Tx = Parameters<Parameters<RunaDatabase['transaction']>[0]>[0];

/** The account aggregate's terms tables, keyed as they travel. */
const ACCOUNT_TERMS = {
  credit_card_terms: creditCardTerms,
  loan_terms: loanTerms,
  asset_terms: assetTerms,
  investment_terms: investmentTerms,
} as const;

/** Drizzle row → column names (the wire and the server use the SQL names). */
function toColumns(table: SQLiteTable, row: Row): Row {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([prop, column]) => [
      column.name,
      row[prop] ?? null,
    ]),
  );
}

function fromColumns(table: SQLiteTable, data: Row): Row {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([prop, column]) => [
      prop,
      data[column.name] ?? null,
    ]),
  );
}

/** fx_rate ids are `date:base:quote:source`, as the outbox records them. */
function rateKey(id: string) {
  const [date = '', base = '', quote = '', source = ''] = id.split(':');
  return and(
    eq(fxRates.date, date),
    eq(fxRates.base, base),
    eq(fxRates.quote, quote),
    eq(fxRates.source, source as 'banxico' | 'manual'),
  );
}

/**
 * The local side of sync (Architecture · Sync): reads the outbox the repositories append to in
 * the same DB transaction as each write, and applies pulled aggregates last-write-wins without
 * queueing them again.
 */
export class SqliteSyncStore implements SyncOutbox, SyncInbox, LocalDataEraser {
  private countQuery: Query<number> | null = null;

  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async pending(limit: number): Promise<OutboxBatch> {
    const rows = this.db
      .select()
      .from(changeLog)
      .where(isNull(changeLog.syncedAt))
      .orderBy(changeLog.id)
      .all();
    const groups = new Map<string, { entity: SyncEntity; id: string; ids: number[]; at: number }>();
    for (const row of rows) {
      const key = `${row.entity}:${row.entityId}`;
      const group = groups.get(key);
      if (group) {
        group.ids.push(row.id);
        group.at = row.changedAt;
      } else if (groups.size < limit) {
        groups.set(key, { entity: row.entity, id: row.entityId, ids: [row.id], at: row.changedAt });
      }
    }
    const records: SyncRecord[] = [];
    const changeIds = new Map<string, number[]>();
    for (const [key, group] of groups) {
      records.push(this.read(group.entity, group.id) ?? this.tombstone(group));
      changeIds.set(key, group.ids);
    }
    return { records, changeIds };
  }

  async markSynced(changeIds: readonly number[], at: number): Promise<void> {
    for (let i = 0; i < changeIds.length; i += 500) {
      this.db
        .update(changeLog)
        .set({ syncedAt: at })
        .where(inArray(changeLog.id, changeIds.slice(i, i + 500)))
        .run();
    }
    this.changes.notify();
  }

  pendingCount(): Query<number> {
    this.countQuery ??= {
      get: async () => this.countPending(),
      observe: (listener) => this.changes.subscribe(() => listener(this.countPending())),
    };
    return this.countQuery;
  }

  async discard(entity: SyncEntity, id: string): Promise<void> {
    this.db.transaction((tx) => {
      this.remove(tx, entity, id);
      tx.delete(changeLog)
        .where(and(eq(changeLog.entity, entity), eq(changeLog.entityId, id)))
        .run();
    });
    this.changes.notify();
  }

  async apply(records: readonly SyncRecord[]): Promise<{ applied: number; skipped: number }> {
    let applied = 0;
    let skipped = 0;
    const now = this.clock.now();
    this.db.transaction((tx) => {
      // Parents arrive in the same batch; check foreign keys at commit.
      tx.run(sql`PRAGMA defer_foreign_keys = ON`);
      for (const record of inApplyOrder(records)) {
        if (!remoteWins(this.localUpdatedAt(record.entity, record.id), record)) {
          skipped += 1;
          continue;
        }
        try {
          tx.transaction((savepoint) => this.write(savepoint, record));
          // What was waiting here lost to a newer version: nothing left to push.
          tx.update(changeLog)
            .set({ syncedAt: now })
            .where(
              and(
                eq(changeLog.entity, record.entity),
                eq(changeLog.entityId, record.id),
                isNull(changeLog.syncedAt),
              ),
            )
            .run();
          applied += 1;
        } catch {
          // A record that breaks a local rule (e.g. a duplicate name) is skipped, not fatal.
          skipped += 1;
        }
      }
    });
    if (applied > 0) this.changes.notify();
    return { applied, skipped };
  }

  async eraseAll(): Promise<void> {
    this.db.transaction((tx) => {
      tx.run(sql`PRAGMA defer_foreign_keys = ON`);
      for (const table of [
        postings,
        transactions,
        schedules,
        creditCardTerms,
        loanTerms,
        assetTerms,
        investmentTerms,
        accounts,
        categories,
        fxRates,
        changeLog,
      ]) {
        tx.delete(table).run();
      }
      // The install id stays: the next sign-in's session is stored under it.
      tx.delete(appSettings).where(ne(appSettings.key, 'installId')).run();
    });
    this.changes.notify();
  }

  private countPending(): number {
    const row = this.db
      .select({
        count: sql<number>`count(DISTINCT ${changeLog.entity} || ':' || ${changeLog.entityId})`,
      })
      .from(changeLog)
      .where(isNull(changeLog.syncedAt))
      .get();
    return row?.count ?? 0;
  }

  private tombstone(group: { entity: SyncEntity; id: string; at: number }): SyncRecord {
    return { entity: group.entity, id: group.id, updatedAt: group.at, deleted: true, data: null };
  }

  /** The aggregate as it travels, or null when it no longer exists here. */
  private read(entity: SyncEntity, id: string): SyncRecord | null {
    const record = (row: Row | undefined, data: Row | null): SyncRecord | null =>
      row
        ? {
            entity,
            id,
            updatedAt: row.updatedAt as number,
            deleted: row.deletedAt != null,
            data,
          }
        : null;
    switch (entity) {
      case 'category': {
        const row = this.db.select().from(categories).where(eq(categories.id, id)).get();
        return record(row, row ? { row: toColumns(categories, row) } : null);
      }
      case 'schedule': {
        const row = this.db.select().from(schedules).where(eq(schedules.id, id)).get();
        return record(row, row ? { row: toColumns(schedules, row) } : null);
      }
      case 'account': {
        const row = this.db.select().from(accounts).where(eq(accounts.id, id)).get();
        if (!row) return null;
        const data: Row = { row: toColumns(accounts, row) };
        for (const [key, table] of Object.entries(ACCOUNT_TERMS)) {
          const terms = this.db.select().from(table).where(eq(table.accountId, id)).get();
          data[key] = terms ? toColumns(table, terms) : null;
        }
        return record(row, data);
      }
      case 'transaction': {
        const row = this.db.select().from(transactions).where(eq(transactions.id, id)).get();
        if (!row) return null;
        const legs = this.db
          .select()
          .from(postings)
          .where(eq(postings.transactionId, id))
          .orderBy(postings.line)
          .all();
        return record(row, {
          row: toColumns(transactions, row),
          postings: legs.map((leg) => toColumns(postings, leg)),
        });
      }
      case 'fx_rate': {
        const row = this.db.select().from(fxRates).where(rateKey(id)).get();
        return row
          ? {
              entity,
              id,
              updatedAt: row.updatedAt,
              deleted: false,
              data: { row: toColumns(fxRates, row) },
            }
          : null;
      }
    }
  }

  private localUpdatedAt(entity: SyncEntity, id: string): number | null {
    const table = {
      category: categories,
      account: accounts,
      schedule: schedules,
      transaction: transactions,
    } as const;
    const row =
      entity === 'fx_rate'
        ? this.db.select({ updatedAt: fxRates.updatedAt }).from(fxRates).where(rateKey(id)).get()
        : this.db
            .select({ updatedAt: table[entity].updatedAt })
            .from(table[entity])
            .where(eq(table[entity].id, id))
            .get();
    return row?.updatedAt ?? null;
  }

  private write(tx: Tx, record: SyncRecord): void {
    if (!record.data) {
      this.remove(tx, record.entity, record.id);
      return;
    }
    const data = record.data as Record<string, Row | Row[] | null>;
    const main = data.row as Row;
    switch (record.entity) {
      case 'category':
        this.upsert(tx, categories, categories.id, main);
        return;
      case 'schedule':
        this.upsert(tx, schedules, schedules.id, main);
        return;
      case 'account':
        this.upsert(tx, accounts, accounts.id, main);
        for (const [key, table] of Object.entries(ACCOUNT_TERMS)) {
          tx.delete(table).where(eq(table.accountId, record.id)).run();
          const terms = data[key] as Row | null;
          if (terms)
            tx.insert(table)
              .values(fromColumns(table, terms) as never)
              .run();
        }
        return;
      case 'transaction':
        this.upsert(tx, transactions, transactions.id, main);
        tx.delete(postings).where(eq(postings.transactionId, record.id)).run();
        for (const leg of (data.postings as Row[] | null) ?? []) {
          tx.insert(postings)
            .values(fromColumns(postings, leg) as never)
            .run();
        }
        return;
      case 'fx_rate':
        tx.insert(fxRates)
          .values(fromColumns(fxRates, main) as never)
          .onConflictDoUpdate({
            target: [fxRates.date, fxRates.base, fxRates.quote, fxRates.source],
            set: { rate: main.rate as string, updatedAt: main.updated_at as number },
          })
          .run();
    }
  }

  private upsert(tx: Tx, table: SQLiteTable, key: Parameters<typeof eq>[0], data: Row): void {
    const values = fromColumns(table, data);
    tx.insert(table)
      .values(values as never)
      .onConflictDoUpdate({ target: key as never, set: values as never })
      .run();
  }

  private remove(tx: Tx, entity: SyncEntity, id: string): void {
    switch (entity) {
      case 'category':
        tx.delete(categories).where(eq(categories.id, id)).run();
        return;
      case 'schedule':
        tx.delete(schedules).where(eq(schedules.id, id)).run();
        return;
      case 'account':
        tx.delete(accounts).where(eq(accounts.id, id)).run();
        return;
      case 'transaction':
        tx.delete(transactions).where(eq(transactions.id, id)).run();
        return;
      case 'fx_rate':
        tx.delete(fxRates).where(rateKey(id)).run();
    }
  }
}
