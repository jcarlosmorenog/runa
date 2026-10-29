import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, max, sql } from 'drizzle-orm';

import type { Account } from '@/domain/accounts';
import { BASE_CURRENCY, type CategoryLeg, monthTotals } from '@/domain/finance';
import { type CurrencyCode, type FxRate, currency, money } from '@/domain/money';
import type { AccountBalance, DayEntry, LedgerQueries, MonthToDate, Query } from '@/domain/ports';
import { type LocalDate, firstOfMonth } from '@/domain/time';

import type { ChangeFeed } from './change-feed';
import type { RunaDatabase } from './database';
import { accounts, categories, fxRates, postings, transactions } from './schema';

/** Statuses that count toward balances (Data model · Invariants 5). */
const COUNTED = ['cleared', 'pending'] as const;
/** Kinds the day list shows until Flow 3 adds transfers. */
const DAY_LIST_KINDS = ['expense', 'income'] as const;

export class SqliteLedgerQueries implements LedgerQueries {
  private readonly queries = new Map<string, Query<unknown>>();

  constructor(
    private readonly db: RunaDatabase,
    private readonly changes: ChangeFeed,
  ) {}

  dayEntries(day: LocalDate): Query<DayEntry[]> {
    return this.live(`day:${day}`, () => {
      const rows = this.db
        .select({
          id: transactions.id,
          seq: transactions.seq,
          kind: transactions.kind,
          status: transactions.status,
          occurredAt: transactions.occurredAt,
          description: transactions.description,
          amountMinor: postings.amountMinor,
          currency: postings.currency,
          accountId: accounts.id,
          accountName: accounts.name,
          categoryId: categories.id,
          categoryName: categories.name,
          categoryIcon: categories.icon,
          categoryColor: categories.color,
        })
        .from(transactions)
        .innerJoin(postings, eq(postings.transactionId, transactions.id))
        .leftJoin(accounts, eq(accounts.id, postings.accountId))
        .leftJoin(categories, eq(categories.id, postings.categoryId))
        .where(
          and(
            eq(transactions.occurredOn, day),
            isNull(transactions.deletedAt),
            inArray(transactions.kind, DAY_LIST_KINDS),
            sql`${transactions.status} <> 'void'`,
          ),
        )
        .orderBy(desc(transactions.occurredAt), desc(transactions.seq), asc(postings.line))
        .all();

      // One expense/income = an account leg + a category leg (or the Uncategorized system leg).
      const entries = new Map<string, DayEntry>();
      for (const row of rows) {
        const entry = entries.get(row.id) ?? {
          id: row.id,
          seq: row.seq,
          kind: row.kind,
          status: row.status,
          occurredAt: row.occurredAt,
          description: row.description,
          amount: money(0, currency(row.currency)),
          account: { id: '', name: '' },
          category: null,
        };
        if (row.accountId && row.accountName !== null) {
          entries.set(row.id, {
            ...entry,
            amount: money(row.amountMinor, currency(row.currency)),
            account: { id: row.accountId, name: row.accountName },
          });
        } else if (row.categoryId && row.categoryName !== null) {
          entries.set(row.id, {
            ...entry,
            category: {
              id: row.categoryId,
              name: row.categoryName,
              icon: row.categoryIcon ?? '',
              color: row.categoryColor ?? '',
            },
          });
        } else {
          entries.set(row.id, entry);
        }
      }
      return [...entries.values()];
    });
  }

  monthToDate(day: LocalDate): Query<MonthToDate> {
    const from = firstOfMonth(day);
    return this.live(`month:${day}`, () => {
      const legs: CategoryLeg[] = this.db
        .select({
          categoryType: categories.type,
          amountMinor: postings.amountMinor,
          currency: postings.currency,
          baseAmountMinor: postings.amountBaseMinor,
        })
        .from(postings)
        .innerJoin(transactions, eq(transactions.id, postings.transactionId))
        .innerJoin(categories, eq(categories.id, postings.categoryId))
        .where(
          and(
            gte(transactions.occurredOn, from),
            lte(transactions.occurredOn, day),
            isNull(transactions.deletedAt),
            inArray(transactions.status, COUNTED),
            inArray(categories.type, ['income', 'expense']),
          ),
        )
        .all()
        .map((row) => ({
          categoryType: row.categoryType as 'income' | 'expense',
          amount: money(row.amountMinor, currency(row.currency)),
          baseAmountMinor: row.baseAmountMinor,
        }));
      return { from, to: day, ...monthTotals(legs, this.latestRates(day)) };
    });
  }

  accountBalances(): Query<AccountBalance[]> {
    return this.live('balances', () => {
      const balances = new Map(
        this.db
          .select({
            accountId: postings.accountId,
            total: sql<number>`sum(${postings.amountMinor})`,
          })
          .from(postings)
          .innerJoin(transactions, eq(transactions.id, postings.transactionId))
          .where(
            and(
              isNotNull(postings.accountId),
              isNull(transactions.deletedAt),
              inArray(transactions.status, COUNTED),
            ),
          )
          .groupBy(postings.accountId)
          .all()
          .map((row) => [row.accountId, row.total]),
      );
      return this.db
        .select()
        .from(accounts)
        .where(and(isNull(accounts.deletedAt), eq(accounts.archived, false)))
        .orderBy(asc(accounts.sortOrder), asc(accounts.name))
        .all()
        .map((row) => {
          const account: Account = {
            id: row.id,
            name: row.name,
            type: row.type,
            currency: currency(row.currency),
            icon: row.icon,
            color: row.color,
            archived: row.archived,
            sortOrder: row.sortOrder,
          };
          return { account, balance: money(balances.get(row.id) ?? 0, account.currency) };
        });
    });
  }

  recentCategoryIds(type: 'expense' | 'income', limit: number): Query<string[]> {
    return this.live(`recent:${type}:${limit}`, () =>
      this.db
        .select({ id: categories.id, last: max(transactions.occurredAt) })
        .from(postings)
        .innerJoin(transactions, eq(transactions.id, postings.transactionId))
        .innerJoin(categories, eq(categories.id, postings.categoryId))
        .where(
          and(
            eq(categories.type, type),
            eq(categories.hidden, false),
            isNull(categories.deletedAt),
            isNull(transactions.deletedAt),
          ),
        )
        .groupBy(categories.id)
        .orderBy(desc(max(transactions.occurredAt)))
        .limit(limit)
        .all()
        .map((row) => row.id),
    );
  }

  lastUsedAccountId(): Query<string | null> {
    return this.live(
      'last-account',
      () =>
        this.db
          .select({ id: accounts.id })
          .from(transactions)
          .innerJoin(postings, eq(postings.transactionId, transactions.id))
          .innerJoin(accounts, eq(accounts.id, postings.accountId))
          .where(
            and(
              inArray(transactions.kind, DAY_LIST_KINDS),
              eq(transactions.source, 'manual'),
              isNull(transactions.deletedAt),
              eq(accounts.archived, false),
              isNull(accounts.deletedAt),
            ),
          )
          .orderBy(desc(transactions.createdAt), desc(transactions.seq))
          .limit(1)
          .get()?.id ?? null,
    );
  }

  /** The newest rate into the base currency on or before `day`, per foreign currency. */
  private latestRates(day: LocalDate): Map<CurrencyCode, FxRate> {
    const rates = new Map<CurrencyCode, FxRate>();
    const rows = this.db
      .select()
      .from(fxRates)
      .where(and(eq(fxRates.quote, BASE_CURRENCY), lte(fxRates.date, day)))
      .orderBy(desc(fxRates.date))
      .all();
    for (const row of rows) {
      const base = currency(row.base);
      if (!rates.has(base)) rates.set(base, { base, quote: BASE_CURRENCY, rate: row.rate });
    }
    return rates;
  }

  /**
   * Synchronous drivers: `get` runs now, `observe` re-runs after every write. One object per key,
   * so screens can call a query in render and hand it straight to useObservable.
   */
  private live<T>(key: string, run: () => T): Query<T> {
    const cached = this.queries.get(key) as Query<T> | undefined;
    if (cached) return cached;
    const query: Query<T> = {
      get: async () => run(),
      observe: (listener) => this.changes.subscribe(() => listener(run())),
    };
    this.queries.set(key, query);
    return query;
  }
}
