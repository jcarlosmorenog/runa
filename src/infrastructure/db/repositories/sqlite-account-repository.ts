import { and, asc, eq, isNull } from 'drizzle-orm';

import type { Account } from '@/domain/accounts';
import { currency } from '@/domain/money';
import type { AccountReader, AccountWriter, Clock } from '@/domain/ports';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { accounts } from '../schema';

type AccountRow = typeof accounts.$inferSelect;

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: currency(row.currency),
    icon: row.icon,
    color: row.color,
    archived: row.archived,
    sortOrder: row.sortOrder,
  };
}

export class SqliteAccountRepository implements AccountReader, AccountWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async getAccount(id: string): Promise<Account | null> {
    const row = this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)))
      .get();
    return row ? toAccount(row) : null;
  }

  async listAccounts({ includeArchived = false } = {}): Promise<Account[]> {
    return this.db
      .select()
      .from(accounts)
      .where(
        and(isNull(accounts.deletedAt), includeArchived ? undefined : eq(accounts.archived, false)),
      )
      .orderBy(asc(accounts.sortOrder), asc(accounts.name))
      .all()
      .map(toAccount);
  }

  async saveAccount({ id, ...fields }: Account): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      tx.insert(accounts)
        .values({ id, ...fields, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({ target: accounts.id, set: { ...fields, updatedAt: now } })
        .run();
      recordChange(tx, 'account', id, 'upsert', now);
    });
    this.changes.notify();
  }
}
