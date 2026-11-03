import { and, asc, eq, inArray, isNull, max, or } from 'drizzle-orm';

import {
  type InvestmentDetail,
  type LedgerRef,
  type Posting,
  type Transaction,
  accountRef,
  assertBalanced,
  categoryRef,
  posting,
  systemRef,
} from '@/domain/ledger';
import { type FxRate, currency, money } from '@/domain/money';
import type {
  CategoryMoves,
  Clock,
  IdGenerator,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import { localDate } from '@/domain/time';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { postings, transactions } from '../schema';

type TransactionRow = typeof transactions.$inferSelect;
type PostingRow = typeof postings.$inferSelect;

function refColumns(ref: LedgerRef) {
  return {
    accountId: ref.type === 'account' ? ref.id : null,
    categoryId: ref.type === 'category' ? ref.id : null,
    systemAccount: ref.type === 'system' ? ref.account : null,
  };
}

function toRef(row: PostingRow): LedgerRef {
  if (row.accountId) return accountRef(row.accountId);
  if (row.categoryId) return categoryRef(row.categoryId);
  if (row.systemAccount) return systemRef(row.systemAccount);
  throw new Error(`Posting ${row.id} has no target`);
}

function toPosting(row: PostingRow): Posting {
  return posting(toRef(row), money(row.amountMinor, currency(row.currency)), row.role);
}

function toFxRate(row: TransactionRow): FxRate | null {
  if (!row.fxBase || !row.fxQuote || !row.fxRate) return null;
  return { base: currency(row.fxBase), quote: currency(row.fxQuote), rate: row.fxRate };
}

export function toTransaction(row: TransactionRow, postingRows: PostingRow[]): Transaction {
  return {
    id: row.id,
    seq: row.seq,
    kind: row.kind,
    postings: postingRows.map(toPosting),
    fxRate: toFxRate(row),
    occurredOn: localDate(row.occurredOn),
    occurredAt: row.occurredAt,
    timeZone: row.timeZone,
    status: row.status,
    description: row.description,
    labelCategoryId: row.labelCategoryId,
    source: row.source,
    scheduleId: row.scheduleId,
    installments:
      row.installmentMonths && row.installmentFirstStatement
        ? {
            months: row.installmentMonths,
            firstStatement: localDate(row.installmentFirstStatement),
          }
        : null,
    // Only investment entries carry it (the field is optional on Transaction).
    ...(row.investment ? { investment: JSON.parse(row.investment) as InvestmentDetail } : {}),
    ...(row.categorySource
      ? {
          categorization: {
            source: row.categorySource,
            confidence: row.categoryConfidence,
            modelVersion: row.categoryModelVersion,
          },
        }
      : {}),
  };
}

export class SqliteTransactionRepository implements TransactionReader, TransactionWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly changes: ChangeFeed,
  ) {}

  async getTransaction(id: string): Promise<Transaction | null> {
    const row = this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
      .get();
    if (!row) return null;
    const postingRows = this.db
      .select()
      .from(postings)
      .where(eq(postings.transactionId, id))
      .orderBy(asc(postings.line))
      .all();
    return toTransaction(row, postingRows);
  }

  async countCategoryUses(categoryIds: readonly string[]): Promise<number> {
    if (categoryIds.length === 0) return 0;
    const ids = [...categoryIds];
    const used = new Set(
      this.db
        .select({ id: transactions.id })
        .from(transactions)
        .leftJoin(postings, eq(postings.transactionId, transactions.id))
        .where(
          and(
            isNull(transactions.deletedAt),
            or(inArray(postings.categoryId, ids), inArray(transactions.labelCategoryId, ids)),
          ),
        )
        .all()
        .map((row) => row.id),
    );
    return used.size;
  }

  async accountTransactions(accountId: string): Promise<Transaction[]> {
    const rows = this.db
      .selectDistinct({ transaction: transactions })
      .from(transactions)
      .innerJoin(postings, eq(postings.transactionId, transactions.id))
      .where(and(eq(postings.accountId, accountId), isNull(transactions.deletedAt)))
      .orderBy(asc(transactions.occurredAt), asc(transactions.seq))
      .all()
      .map((row) => row.transaction);
    return this.withPostings(rows);
  }

  async allTransactions(): Promise<Transaction[]> {
    const rows = this.db
      .select()
      .from(transactions)
      .where(isNull(transactions.deletedAt))
      .orderBy(asc(transactions.occurredAt), asc(transactions.seq))
      .all();
    return this.withPostings(rows);
  }

  async seriesTransactions(scheduleId: string): Promise<Transaction[]> {
    const rows = this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.scheduleId, scheduleId), isNull(transactions.deletedAt)))
      .orderBy(asc(transactions.occurredAt), asc(transactions.seq))
      .all();
    return this.withPostings(rows);
  }

  private withPostings(rows: TransactionRow[]): Transaction[] {
    if (rows.length === 0) return [];
    const legs = this.db
      .select()
      .from(postings)
      .where(
        inArray(
          postings.transactionId,
          rows.map((row) => row.id),
        ),
      )
      .orderBy(asc(postings.line))
      .all();
    return rows.map((row) =>
      toTransaction(
        row,
        legs.filter((leg) => leg.transactionId === row.id),
      ),
    );
  }

  async reassignCategories(fromIds: readonly string[], toId: string): Promise<CategoryMoves> {
    if (fromIds.length === 0) return { postings: [], labels: [] };
    const ids = [...fromIds];
    const now = this.clock.now();
    const moves = this.db.transaction((tx) => {
      const movedPostings = tx
        .select({
          transactionId: postings.transactionId,
          line: postings.line,
          categoryId: postings.categoryId,
        })
        .from(postings)
        .where(inArray(postings.categoryId, ids))
        .all()
        .map((row) => ({ ...row, categoryId: row.categoryId! }));
      const movedLabels = tx
        .select({ transactionId: transactions.id, categoryId: transactions.labelCategoryId })
        .from(transactions)
        .where(inArray(transactions.labelCategoryId, ids))
        .all()
        .map((row) => ({ ...row, categoryId: row.categoryId! }));
      tx.update(postings).set({ categoryId: toId }).where(inArray(postings.categoryId, ids)).run();
      tx.update(transactions)
        .set({ labelCategoryId: toId })
        .where(inArray(transactions.labelCategoryId, ids))
        .run();
      this.touch(
        tx,
        [...movedPostings, ...movedLabels].map((m) => m.transactionId),
        now,
      );
      return { postings: movedPostings, labels: movedLabels };
    });
    if (moves.postings.length + moves.labels.length > 0) this.changes.notify();
    return moves;
  }

  async restoreCategoryMoves(moves: CategoryMoves): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      for (const move of moves.postings) {
        tx.update(postings)
          .set({ categoryId: move.categoryId })
          .where(and(eq(postings.transactionId, move.transactionId), eq(postings.line, move.line)))
          .run();
      }
      for (const move of moves.labels) {
        tx.update(transactions)
          .set({ labelCategoryId: move.categoryId })
          .where(eq(transactions.id, move.transactionId))
          .run();
      }
      this.touch(
        tx,
        [...moves.postings, ...moves.labels].map((m) => m.transactionId),
        now,
      );
    });
    this.changes.notify();
  }

  /** Each changed transaction syncs as a whole: bump it and log it once. */
  private touch(tx: Pick<RunaDatabase, 'update' | 'insert'>, ids: string[], now: number): void {
    for (const id of new Set(ids)) {
      tx.update(transactions).set({ updatedAt: now }).where(eq(transactions.id, id)).run();
      recordChange(tx, 'transaction', id, 'upsert', now);
    }
  }

  async saveTransaction(transaction: Transaction): Promise<Transaction> {
    assertBalanced(transaction.postings);
    const now = this.clock.now();
    const {
      id,
      postings: legs,
      fxRate,
      seq: _seq,
      installments,
      investment,
      categorization,
      ...fields
    } = transaction;

    const seq = this.db.transaction((tx) => {
      const existing = tx
        .select({ seq: transactions.seq })
        .from(transactions)
        .where(eq(transactions.id, id))
        .get();
      const last = tx
        .select({ seq: max(transactions.seq) })
        .from(transactions)
        .get();
      const seq = existing?.seq ?? transaction.seq ?? (last?.seq ?? 0) + 1;

      const values = {
        ...fields,
        seq,
        fxBase: fxRate?.base ?? null,
        fxQuote: fxRate?.quote ?? null,
        fxRate: fxRate?.rate ?? null,
        installmentMonths: installments?.months ?? null,
        installmentFirstStatement: installments?.firstStatement ?? null,
        investment: investment ? JSON.stringify(investment) : null,
        categorySource: categorization?.source ?? null,
        categoryConfidence: categorization?.confidence ?? null,
        categoryModelVersion: categorization?.modelVersion ?? null,
      };
      tx.insert(transactions)
        .values({ id, ...values, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({ target: transactions.id, set: { ...values, updatedAt: now } })
        .run();

      tx.delete(postings).where(eq(postings.transactionId, id)).run();
      tx.insert(postings)
        .values(
          legs.map((leg, line) => ({
            id: this.ids.next(),
            transactionId: id,
            line,
            ...refColumns(leg.ref),
            amountMinor: leg.amount.amountMinor,
            currency: leg.amount.currency,
            role: leg.role,
          })),
        )
        .run();

      recordChange(tx, 'transaction', id, 'upsert', now);
      return seq;
    });

    this.changes.notify();
    return { ...transaction, seq };
  }

  async deleteTransaction(id: string): Promise<void> {
    this.setDeleted(id, this.clock.now());
  }

  async restoreTransaction(id: string): Promise<void> {
    this.setDeleted(id, null);
  }

  private setDeleted(id: string, deletedAt: number | null): void {
    const now = this.clock.now();
    const changed = this.db.transaction((tx) => {
      const row = tx
        .select({ deletedAt: transactions.deletedAt })
        .from(transactions)
        .where(eq(transactions.id, id))
        .get();
      if (!row || (row.deletedAt === null) === (deletedAt === null)) return false;
      tx.update(transactions)
        .set({ deletedAt, updatedAt: now })
        .where(eq(transactions.id, id))
        .run();
      recordChange(tx, 'transaction', id, deletedAt === null ? 'upsert' : 'delete', now);
      return true;
    });
    if (changed) this.changes.notify();
  }
}
