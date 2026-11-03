import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  or,
  sql,
} from 'drizzle-orm';

import type { Category, CategoryType } from '@/domain/categories';
import {
  BASE_CURRENCY,
  type CardStatus,
  type CategoryLeg,
  type DatedRate,
  type NetWorth,
  baseAmount,
  cardStatus,
  holdingValue,
  holdingsOf,
  investmentSummary,
  monthTotals,
  netWorth,
  ratesOn,
  realizedBetween,
  valueHistory,
} from '@/domain/finance';
import {
  type CardToPay,
  type CategoryInfo,
  type InsightLeg,
  UPCOMING_DAYS,
  type UpcomingItem,
  balancesAt,
  categoryShares,
  categoryTotals,
  insightPeriods,
  lastDayOf,
  monthEnds,
  nativeTotals,
  periodTotals,
  shiftMonth,
  subcategoryShares,
  upcoming,
} from '@/domain/insights';
import { type CurrencyCode, type Money, convert, currency, money } from '@/domain/money';
import { type DayEntry, type Transaction, toDayEntry } from '@/domain/ledger';
import type {
  AccountBalance,
  AccountDetail,
  AccountMonth,
  CategoryUsage,
  CategoryInsightView,
  InsightsView,
  LedgerQueries,
  MonthToDate,
  Query,
  AssetView,
  InvestmentView,
  LoanView,
  ReferenceRate,
  SeriesView,
  StoredTransaction,
} from '@/domain/ports';
import { type LocalDate, addDays, firstOfMonth, localDate } from '@/domain/time';

import type { ChangeFeed } from './change-feed';
import type { RunaDatabase } from './database';
import { withCardTerms } from './repositories/sqlite-account-repository';
import { toCategory } from './repositories/sqlite-category-repository';
import { toTransaction } from './repositories/sqlite-transaction-repository';
import { toSchedule } from './repositories/sqlite-schedule-repository';
import { toDatedRate } from './repositories/sqlite-fx-rate-repository';
import {
  accounts,
  categories,
  changeLog,
  fxRates,
  postings,
  schedules,
  transactions,
} from './schema';

/** Statuses that count toward balances (Data model · Invariants 5). */
const COUNTED = ['cleared', 'pending'] as const;
/** Kinds the day list shows (Flow 2 C, Flow 3 D, S10). Assets and others join with M2.3. */
const DAY_LIST_KINDS = [
  'expense',
  'income',
  'transfer',
  'card_payment',
  'exchange',
  'loan_payment',
  'asset_purchase',
  'investment_buy',
  'investment_sell',
  'asset_sale',
  'lending',
  'lending_repayment',
] as const;
/** An account's activity (Flow 5 C): the day-list kinds plus balance adjustments. */
const ACCOUNT_LIST_KINDS = [...DAY_LIST_KINDS, 'adjustment', 'revaluation'] as const;
/** Real money in and out of an account; opening balances and adjustments aren't flows. */
const ACCOUNT_FLOW_KINDS = DAY_LIST_KINDS;
/** An asset's value history (Flow 5 G): how it started, its revaluations, its sale. */
const ASSET_HISTORY_KINDS = new Set([
  'opening_balance',
  'asset_purchase',
  'revaluation',
  'asset_sale',
  'lending',
  'lending_repayment',
]);
const localDateOrNull = (day: string | undefined) => (day ? localDate(day) : null);
/** Kinds quick add records: the last used account comes from these. */
const QUICK_ADD_KINDS = ['expense', 'income'] as const;

export class SqliteLedgerQueries implements LedgerQueries {
  private readonly queries = new Map<string, Query<unknown>>();

  constructor(
    private readonly db: RunaDatabase,
    private readonly changes: ChangeFeed,
  ) {}

  dayEntries(day: LocalDate): Query<DayEntry[]> {
    return this.live(`day:${day}`, () => {
      const rows = this.db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.occurredOn, day),
            isNull(transactions.deletedAt),
            inArray(transactions.kind, DAY_LIST_KINDS),
            sql`${transactions.status} <> 'void'`,
          ),
        )
        .orderBy(desc(transactions.occurredAt), desc(transactions.seq))
        .all();
      return this.toEntries(rows);
    });
  }

  dueEntries(today: LocalDate): Query<DayEntry[]> {
    return this.live(`due:${today}`, () => {
      const rows = this.db
        .select()
        .from(transactions)
        .where(
          and(
            eq(transactions.status, 'scheduled'),
            lte(transactions.occurredOn, today),
            isNull(transactions.deletedAt),
            inArray(transactions.kind, DAY_LIST_KINDS),
          ),
        )
        .orderBy(asc(transactions.occurredOn), asc(transactions.occurredAt), asc(transactions.seq))
        .all();
      return this.toEntries(rows);
    });
  }

  series(scheduleId: string): Query<SeriesView | null> {
    return this.live(`series:${scheduleId}`, () => {
      const row = this.db
        .select()
        .from(schedules)
        .where(and(eq(schedules.id, scheduleId), isNull(schedules.deletedAt)))
        .get();
      if (!row) return null;
      const rows = this.db
        .select()
        .from(transactions)
        .where(and(eq(transactions.scheduleId, scheduleId), isNull(transactions.deletedAt)))
        .orderBy(asc(transactions.occurredOn), asc(transactions.occurredAt), asc(transactions.seq))
        .all();
      return { schedule: toSchedule(row), entries: this.toEntries(rows) };
    });
  }

  loan(accountId: string): Query<LoanView | null> {
    return this.live(`loan:${accountId}`, () => this.loanOf(accountId));
  }

  private loanOf(accountId: string): LoanView | null {
    const row = this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, accountId), isNull(accounts.deletedAt)))
      .get();
    const account = row ? withCardTerms(this.db, [row])[0]! : null;
    if (!account?.loanTerms) return null;
    const owed = money(-(this.accountTotals(accountId).get(accountId) ?? 0), account.currency);
    const schedule = this.db
      .select({ id: schedules.id })
      .from(schedules)
      .where(and(eq(schedules.loanAccountId, accountId), isNull(schedules.deletedAt)))
      .get();
    const payments = schedule
      ? this.toEntries(
          this.db
            .select()
            .from(transactions)
            .where(and(eq(transactions.scheduleId, schedule.id), isNull(transactions.deletedAt)))
            .orderBy(asc(transactions.occurredOn), asc(transactions.seq))
            .all(),
        )
      : [];
    const scheduled = payments.filter((p) => p.status === 'scheduled');
    // Extra payments (S11): loan payments outside the series, all to principal.
    const extraIds = this.db
      .selectDistinct({ id: postings.transactionId })
      .from(postings)
      .where(eq(postings.accountId, accountId))
      .all()
      .map((r) => r.id);
    const extras =
      extraIds.length === 0
        ? []
        : this.toEntries(
            this.db
              .select()
              .from(transactions)
              .where(
                and(
                  inArray(transactions.id, extraIds),
                  eq(transactions.kind, 'loan_payment'),
                  isNull(transactions.scheduleId),
                  isNull(transactions.deletedAt),
                  inArray(transactions.status, COUNTED),
                ),
              )
              .orderBy(asc(transactions.occurredOn), asc(transactions.occurredAt))
              .all(),
          );
    return {
      account,
      terms: account.loanTerms,
      owed,
      payments,
      extras,
      left: scheduled.length,
      paid:
        account.loanTerms.paymentsBefore +
        payments.filter((p) => p.status === 'cleared' || p.status === 'pending').length,
      next: scheduled[0] ?? null,
    };
  }

  /** The account's posted (cleared or pending) transactions in date order, with their legs. */
  private postedTransactions(accountId: string): Transaction[] {
    const ids = this.db
      .selectDistinct({ id: postings.transactionId })
      .from(postings)
      .where(eq(postings.accountId, accountId))
      .all()
      .map((r) => r.id);
    const rows =
      ids.length === 0
        ? []
        : this.db
            .select()
            .from(transactions)
            .where(
              and(
                inArray(transactions.id, ids),
                isNull(transactions.deletedAt),
                inArray(transactions.status, COUNTED),
              ),
            )
            .orderBy(
              asc(transactions.occurredOn),
              asc(transactions.occurredAt),
              asc(transactions.seq),
            )
            .all();
    const legs =
      rows.length === 0
        ? []
        : this.db
            .select()
            .from(postings)
            .where(
              inArray(
                postings.transactionId,
                rows.map((r) => r.id),
              ),
            )
            .orderBy(asc(postings.line))
            .all();
    const txs = rows.map((r) =>
      toTransaction(
        r,
        legs.filter((l) => l.transactionId === r.id),
      ),
    );
    return txs;
  }

  investment(accountId: string): Query<InvestmentView | null> {
    return this.live(`investment:${accountId}`, () => this.investmentOf(accountId));
  }

  private investmentOf(accountId: string): InvestmentView | null {
    const row = this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, accountId), isNull(accounts.deletedAt)))
      .get();
    const account = row ? withCardTerms(this.db, [row])[0]! : null;
    if (!account?.investmentTerms) return null;
    const code = account.currency;
    const txs = this.postedTransactions(accountId);
    const value = money(this.accountTotals(accountId).get(accountId) ?? 0, code);
    const held = holdingsOf(txs);
    const summary = investmentSummary(value, held);

    // Revaluations: each with the value after it; `revalued` = all their Unrealized G/L legs.
    const history = valueHistory(txs, accountId, code);
    const revalued = history.revalued.amountMinor;
    const revaluations: InvestmentView['revaluations'] = history.changes
      .filter((c) => c.kind === 'revaluation')
      .map(({ id, occurredOn, valueAfter, difference }) => ({
        id,
        occurredOn,
        valueAfter,
        difference,
      }));
    const holdingsMode = account.investmentTerms.trackBy === 'holdings';
    const gain = holdingsMode ? summary.gain : money(revalued, code);
    const cost = holdingsMode ? summary.costMinor : value.amountMinor - revalued;
    return {
      account,
      trackBy: account.investmentTerms.trackBy,
      value,
      holdings: held.map((h) => {
        const worth = holdingValue(h, code);
        return { ...h, value: worth, gain: money(worth.amountMinor - h.costMinor, code) };
      }),
      cash: summary.cash,
      gain,
      gainShare: cost > 0 ? gain.amountMinor / cost : null,
      lastRevaluedOn: revaluations[0]?.occurredOn ?? null,
      revaluations,
    };
  }

  asset(accountId: string): Query<AssetView | null> {
    return this.live(`asset:${accountId}`, () => {
      const row = this.db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, accountId), isNull(accounts.deletedAt)))
        .get();
      const account = row ? withCardTerms(this.db, [row])[0]! : null;
      if (!account?.assetTerms) return null;
      const code = account.currency;
      const txs = this.postedTransactions(accountId);
      const { changes } = valueHistory(txs, accountId, code);
      const history = changes.filter((c) => ASSET_HISTORY_KINDS.has(c.kind));
      const sold = txs.findLast((t) => t.kind === 'asset_sale');
      const intoLeg = sold?.postings.find(
        (p) => p.ref.type === 'account' && p.ref.id !== accountId,
      );
      const intoId = intoLeg?.ref.type === 'account' ? intoLeg.ref.id : null;
      const into = intoId
        ? (this.db
            .select({ id: accounts.id, name: accounts.name })
            .from(accounts)
            .where(eq(accounts.id, intoId))
            .get() ?? null)
        : null;
      return {
        account,
        value: money(this.accountTotals(accountId).get(accountId) ?? 0, code),
        lastRevaluedOn: history.find((c) => c.kind === 'revaluation')?.occurredOn ?? null,
        history,
        sale: sold
          ? {
              id: sold.id,
              occurredOn: sold.occurredOn,
              received: intoLeg?.amount ?? money(0, code),
              into,
              difference: money(
                (intoLeg?.amount.amountMinor ?? 0) +
                  (changes.find((c) => c.id === sold.id)?.difference.amountMinor ?? 0),
                code,
              ),
            }
          : null,
        lending: account.assetTerms.lending ? lendingTotals(txs, accountId, code) : null,
      };
    });
  }

  allSeries(): Query<SeriesView[]> {
    return this.live('all-series', () => {
      const rows = this.db
        .select()
        .from(schedules)
        .where(isNull(schedules.deletedAt))
        .orderBy(asc(schedules.createdAt))
        .all();
      if (rows.length === 0) return [];
      const entries = this.toEntries(
        this.db
          .select()
          .from(transactions)
          .where(
            and(
              inArray(
                transactions.scheduleId,
                rows.map((r) => r.id),
              ),
              isNull(transactions.deletedAt),
            ),
          )
          .orderBy(
            asc(transactions.occurredOn),
            asc(transactions.occurredAt),
            asc(transactions.seq),
          )
          .all(),
      );
      return rows.map((row) => ({
        schedule: toSchedule(row),
        entries: entries.filter((e) => e.scheduleId === row.id),
      }));
    });
  }

  /** Rows → day-list entries. A deleted category reads as Uncategorized (null). */
  private toEntries(rows: (typeof transactions.$inferSelect)[]): DayEntry[] {
    if (rows.length === 0) return [];
    const legs = this.db
      .select()
      .from(postings)
      .where(
        inArray(
          postings.transactionId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(postings.line))
      .all();
    // Account names include archived and deleted ones: old rows keep showing what they were.
    const accountNames = new Map(
      this.db
        .select({
          id: accounts.id,
          name: accounts.name,
          icon: accounts.icon,
          color: accounts.color,
        })
        .from(accounts)
        .all()
        .map((a) => [a.id, a]),
    );
    const looks = new Map(
      this.db
        .select({
          id: categories.id,
          name: categories.name,
          icon: categories.icon,
          color: categories.color,
        })
        .from(categories)
        .where(isNull(categories.deletedAt))
        .all()
        .map((c) => [c.id, c]),
    );
    // Deleted series too: their past occurrences keep the badge.
    const scheduleIds = [...new Set(rows.flatMap((r) => (r.scheduleId ? [r.scheduleId] : [])))];
    const cadences = new Map(
      scheduleIds.length === 0
        ? []
        : this.db
            .select()
            .from(schedules)
            .where(inArray(schedules.id, scheduleIds))
            .all()
            .map((s) => {
              const { recurrence, amountVaries } = toSchedule(s);
              return [s.id, { recurrence, amountVaries }];
            }),
    );
    const lookup = {
      account: (id: string) => accountNames.get(id),
      category: (id: string) => looks.get(id),
      schedule: (id: string) => cadences.get(id),
    };
    return rows.map((row) =>
      toDayEntry(
        toTransaction(
          row,
          legs.filter((leg) => leg.transactionId === row.id),
        ),
        lookup,
      ),
    );
  }

  allCategories(type: CategoryType): Query<Category[]> {
    return this.live(`all-categories:${type}`, () =>
      this.db
        .select()
        .from(categories)
        .where(and(eq(categories.type, type), isNull(categories.deletedAt)))
        .orderBy(asc(categories.sortOrder), asc(categories.nameKey))
        .all()
        .map(toCategory),
    );
  }

  categoryUsage(today: LocalDate): Query<Readonly<Record<string, CategoryUsage>>> {
    const from = firstOfMonth(today);
    return this.live(`usage:${today}`, () => {
      const usage: Record<string, { entries: Set<string>; month: number }> = {};
      const entry = (id: string) => (usage[id] ??= { entries: new Set(), month: 0 });
      const legs = this.db
        .select({
          categoryId: postings.categoryId,
          transactionId: postings.transactionId,
          amountMinor: postings.amountMinor,
          currency: postings.currency,
          baseMinor: postings.amountBaseMinor,
          occurredOn: transactions.occurredOn,
          status: transactions.status,
        })
        .from(postings)
        .innerJoin(transactions, eq(transactions.id, postings.transactionId))
        .where(and(isNotNull(postings.categoryId), isNull(transactions.deletedAt)))
        .all();
      const rates = this.allRates();
      for (const leg of legs) {
        const u = entry(leg.categoryId!);
        u.entries.add(leg.transactionId);
        const counted = leg.status === 'cleared' || leg.status === 'pending';
        if (!counted || leg.occurredOn < from || leg.occurredOn > today) continue;
        const base = baseAmount(
          {
            amount: money(leg.amountMinor, currency(leg.currency)),
            occurredOn: localDate(leg.occurredOn),
            baseAmountMinor: leg.baseMinor,
          },
          rates,
        );
        if (base) u.month += Math.abs(base.minor);
      }
      const labels = this.db
        .select({ id: transactions.id, labelId: transactions.labelCategoryId })
        .from(transactions)
        .where(and(isNotNull(transactions.labelCategoryId), isNull(transactions.deletedAt)))
        .all();
      for (const label of labels) entry(label.labelId!).entries.add(label.id);
      return Object.fromEntries(
        Object.entries(usage).map(([id, u]) => [
          id,
          { entries: u.entries.size, monthTotal: money(u.month, BASE_CURRENCY) },
        ]),
      );
    });
  }

  uncategorized(type: 'expense' | 'income'): Query<DayEntry[]> {
    return this.live(`uncategorized:${type}`, () => {
      const ids = this.db
        .selectDistinct({ id: postings.transactionId })
        .from(postings)
        .innerJoin(categories, eq(categories.id, postings.categoryId))
        .where(and(eq(categories.type, type), isNotNull(categories.deletedAt)))
        .all()
        .map((row) => row.id);
      if (ids.length === 0) return [];
      const rows = this.db
        .select()
        .from(transactions)
        .where(and(inArray(transactions.id, ids), isNull(transactions.deletedAt)))
        .orderBy(desc(transactions.occurredAt), desc(transactions.seq))
        .all();
      return this.toEntries(rows);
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
          occurredOn: transactions.occurredOn,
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
          occurredOn: localDate(row.occurredOn),
          baseAmountMinor: row.baseAmountMinor,
        }));
      return { from, to: day, ...monthTotals(legs, this.allRates()) };
    });
  }

  transaction(id: string): Query<StoredTransaction | null> {
    return this.live(`transaction:${id}`, () => {
      const row = this.db
        .select()
        .from(transactions)
        .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
        .get();
      if (!row) return null;
      const legs = this.db
        .select()
        .from(postings)
        .where(eq(postings.transactionId, id))
        .orderBy(asc(postings.line))
        .all();
      return { transaction: toTransaction(row, legs), updatedAt: row.updatedAt };
    });
  }

  categories(type: CategoryType): Query<Category[]> {
    return this.live(`categories:${type}`, () =>
      this.db
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.type, type),
            eq(categories.hidden, false),
            isNull(categories.deletedAt),
          ),
        )
        .orderBy(asc(categories.sortOrder), asc(categories.nameKey))
        .all()
        .map(toCategory),
    );
  }

  accountBalances(): Query<AccountBalance[]> {
    return this.live('balances', () => this.balances());
  }

  netWorth(day: LocalDate): Query<NetWorth> {
    return this.live(`networth:${day}`, () =>
      netWorth(this.balances(), ratesOn(this.allRates(), BASE_CURRENCY, day)),
    );
  }

  /** Open accounts in list order with their cleared + pending balances. */
  private balances(archived = false): AccountBalance[] {
    const totals = this.accountTotals();
    const rows = this.db
      .select()
      .from(accounts)
      .where(and(isNull(accounts.deletedAt), eq(accounts.archived, archived)))
      .orderBy(asc(accounts.sortOrder), asc(accounts.name))
      .all();
    return withCardTerms(this.db, rows).map((account) => ({
      account,
      balance: money(totals.get(account.id) ?? 0, account.currency),
    }));
  }

  /** Per account id: the sum of its cleared and pending postings. */
  private accountTotals(accountId?: string): Map<string | null, number> {
    return new Map(
      this.db
        .select({
          accountId: postings.accountId,
          total: sql<number>`sum(${postings.amountMinor})`,
        })
        .from(postings)
        .innerJoin(transactions, eq(transactions.id, postings.transactionId))
        .where(
          and(
            accountId ? eq(postings.accountId, accountId) : isNotNull(postings.accountId),
            isNull(transactions.deletedAt),
            inArray(transactions.status, COUNTED),
          ),
        )
        .groupBy(postings.accountId)
        .all()
        .map((row) => [row.accountId, row.total]),
    );
  }

  archivedAccounts(): Query<AccountBalance[]> {
    return this.live('archived', () => this.balances(true));
  }

  account(id: string): Query<AccountDetail | null> {
    return this.live(`account:${id}`, () => {
      const row = this.db
        .select()
        .from(accounts)
        .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)))
        .get();
      if (!row) return null;
      const [account] = withCardTerms(this.db, [row]);
      const kinds = this.db
        .select({ kind: transactions.kind, occurredOn: transactions.occurredOn })
        .from(transactions)
        .innerJoin(postings, eq(postings.transactionId, transactions.id))
        .where(and(eq(postings.accountId, id), isNull(transactions.deletedAt)))
        .orderBy(asc(transactions.occurredOn))
        .all();
      return {
        account: account!,
        balance: money(this.accountTotals(id).get(id) ?? 0, account!.currency),
        openedOn: localDateOrNull(kinds.find((k) => k.kind === 'opening_balance')?.occurredOn),
        hasEntries: kinds.some((k) => k.kind !== 'opening_balance'),
      };
    });
  }

  accountEntries(accountId: string): Query<DayEntry[]> {
    return this.live(`account-entries:${accountId}`, () => {
      const ids = this.db
        .selectDistinct({ id: postings.transactionId })
        .from(postings)
        .where(eq(postings.accountId, accountId))
        .all()
        .map((row) => row.id);
      if (ids.length === 0) return [];
      const rows = this.db
        .select()
        .from(transactions)
        .where(
          and(
            inArray(transactions.id, ids),
            isNull(transactions.deletedAt),
            inArray(transactions.kind, ACCOUNT_LIST_KINDS),
            sql`${transactions.status} <> 'void'`,
          ),
        )
        .orderBy(desc(transactions.occurredAt), desc(transactions.seq))
        .all();
      return this.toEntries(rows);
    });
  }

  cardStatus(accountId: string, day: LocalDate): Query<CardStatus | null> {
    return this.live(`card:${accountId}:${day}`, () => this.cardStatusOf(accountId, day));
  }

  private cardStatusOf(accountId: string, day: LocalDate): CardStatus | null {
    const row = this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, accountId), isNull(accounts.deletedAt)))
      .get();
    const [account] = row ? withCardTerms(this.db, [row]) : [];
    if (!account?.cardTerms) return null;
    const movements = this.db
      .select({
        transactionId: transactions.id,
        occurredOn: transactions.occurredOn,
        kind: transactions.kind,
        amountMinor: postings.amountMinor,
        installmentMonths: transactions.installmentMonths,
        installmentFirstStatement: transactions.installmentFirstStatement,
      })
      .from(postings)
      .innerJoin(transactions, eq(transactions.id, postings.transactionId))
      .where(
        and(
          eq(postings.accountId, accountId),
          isNull(transactions.deletedAt),
          inArray(transactions.status, COUNTED),
        ),
      )
      .all()
      .map((m) => ({
        transactionId: m.transactionId,
        occurredOn: localDate(m.occurredOn),
        kind: m.kind,
        amount: money(m.amountMinor, account.currency),
        installments:
          m.installmentMonths && m.installmentFirstStatement
            ? {
                months: m.installmentMonths,
                firstStatement: localDate(m.installmentFirstStatement),
              }
            : null,
      }));
    const balance = money(this.accountTotals(accountId).get(accountId) ?? 0, account.currency);
    return cardStatus({
      terms: account.cardTerms,
      currency: account.currency,
      balance,
      movements,
      today: day,
    });
  }

  accountMonth(accountId: string, day: LocalDate): Query<AccountMonth> {
    const from = firstOfMonth(day);
    return this.live(`account-month:${accountId}:${day}`, () => {
      const account = this.db
        .select({ currency: accounts.currency })
        .from(accounts)
        .where(eq(accounts.id, accountId))
        .get();
      const code = currency(account?.currency ?? BASE_CURRENCY);
      const row = this.db
        .select({
          inMinor: sql<number>`coalesce(sum(case when ${postings.amountMinor} > 0 then ${postings.amountMinor} end), 0)`,
          outMinor: sql<number>`coalesce(sum(case when ${postings.amountMinor} < 0 then -${postings.amountMinor} end), 0)`,
        })
        .from(postings)
        .innerJoin(transactions, eq(transactions.id, postings.transactionId))
        .where(
          and(
            eq(postings.accountId, accountId),
            gte(transactions.occurredOn, from),
            lte(transactions.occurredOn, day),
            isNull(transactions.deletedAt),
            inArray(transactions.status, COUNTED),
            inArray(transactions.kind, ACCOUNT_FLOW_KINDS),
          ),
        )
        .get();
      return {
        from,
        to: day,
        in: money(row?.inMinor ?? 0, code),
        out: money(row?.outMinor ?? 0, code),
      };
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
              inArray(transactions.kind, QUICK_ADD_KINDS),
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

  lastTransferTargetId(fromAccountId: string): Query<string | null> {
    return this.live(`last-target:${fromAccountId}`, () => {
      const lastMove = this.db
        .select({ id: transactions.id })
        .from(transactions)
        .innerJoin(postings, eq(postings.transactionId, transactions.id))
        .where(
          and(
            inArray(transactions.kind, ['transfer', 'card_payment', 'exchange']),
            isNull(transactions.deletedAt),
            eq(postings.accountId, fromAccountId),
            sql`${postings.amountMinor} < 0`,
          ),
        )
        .orderBy(desc(transactions.createdAt), desc(transactions.seq))
        .limit(1)
        .get();
      if (!lastMove) return null;
      return (
        this.db
          .select({ id: accounts.id })
          .from(postings)
          .innerJoin(accounts, eq(accounts.id, postings.accountId))
          .where(
            and(
              eq(postings.transactionId, lastMove.id),
              sql`${postings.amountMinor} > 0`,
              eq(accounts.archived, false),
              isNull(accounts.deletedAt),
            ),
          )
          .get()?.id ?? null
      );
    });
  }

  rates(): Query<DatedRate[]> {
    return this.live('rates', () => this.allRates());
  }

  referenceRate(base: CurrencyCode, quote: CurrencyCode): Query<ReferenceRate | null> {
    return this.live(`rate:${base}:${quote}`, () => {
      const row = this.db
        .select()
        .from(fxRates)
        .where(
          or(
            and(eq(fxRates.base, base), eq(fxRates.quote, quote)),
            and(eq(fxRates.base, quote), eq(fxRates.quote, base)),
          ),
        )
        .orderBy(desc(fxRates.date), desc(fxRates.source))
        .limit(1)
        .get();
      if (!row) return null;
      return {
        base: currency(row.base),
        quote: currency(row.quote),
        rate: row.rate,
        date: localDate(row.date),
      };
    });
  }

  /** Every stored rate, newest day first (manual before Banxico on the same day). */
  private allRates(): DatedRate[] {
    return this.db
      .select()
      .from(fxRates)
      .orderBy(desc(fxRates.date), desc(fxRates.source))
      .all()
      .map(toDatedRate);
  }

  /**
   * Synchronous drivers: `get` runs now, `observe` re-runs after every write. One object per key,
   * so screens can call a query in render and hand it straight to useObservable.
   */
  categoryInsight(
    categoryId: string,
    month: LocalDate,
    today: LocalDate,
  ): Query<CategoryInsightView | null> {
    return this.live(`category-insight:${categoryId}:${firstOfMonth(month)}:${today}`, () => {
      const { legs, categoryInfo, rates, firstMonth } = this.insightInputs();
      const category = categoryInfo.get(categoryId);
      if (!category || (category.type !== 'expense' && category.type !== 'income')) return null;
      const periods = insightPeriods(month, today);
      const hasPrevious = !!firstMonth && firstMonth <= periods.previous.from;
      const months = monthEnds(periods.current.to, 6, firstMonth).map((day) => firstOfMonth(day));
      const totals = categoryTotals(
        legs,
        months.map((m) => insightPeriods(m, today).current),
        categoryId,
        categoryInfo,
        rates,
      );
      const [previousTotal] = categoryTotals(
        legs,
        [periods.previous],
        categoryId,
        categoryInfo,
        rates,
      );
      return {
        type: category.type,
        period: periods.current,
        previousPeriod: periods.previous,
        total: totals[totals.length - 1]!,
        previousTotal: hasPrevious ? previousTotal! : null,
        months: months.map((m, i) => ({ month: m, total: totals[i]! })),
        subcategories: subcategoryShares(legs, periods.current, categoryId, categoryInfo, rates),
      };
    });
  }

  unsyncedEntries(): Query<DayEntry[]> {
    return this.live('unsynced', () => {
      const ids = this.db
        .selectDistinct({ id: changeLog.entityId })
        .from(changeLog)
        .where(and(eq(changeLog.entity, 'transaction'), isNull(changeLog.syncedAt)))
        .all()
        .map((row) => row.id);
      if (ids.length === 0) return [];
      const rows = this.db
        .select()
        .from(transactions)
        .where(and(inArray(transactions.id, ids), isNull(transactions.deletedAt)))
        .orderBy(desc(transactions.occurredAt), desc(transactions.seq))
        .all();
      return this.toEntries(rows);
    });
  }

  periodEntries(from: LocalDate, to: LocalDate): Query<DayEntry[]> {
    return this.live(`period:${from}:${to}`, () => {
      const rows = this.db
        .select()
        .from(transactions)
        .where(
          and(
            gte(transactions.occurredOn, from),
            lte(transactions.occurredOn, to),
            isNull(transactions.deletedAt),
            inArray(transactions.kind, DAY_LIST_KINDS),
            inArray(transactions.status, COUNTED),
          ),
        )
        .orderBy(
          desc(transactions.occurredOn),
          desc(transactions.occurredAt),
          desc(transactions.seq),
        )
        .all();
      return this.toEntries(rows);
    });
  }

  insights(month: LocalDate, today: LocalDate): Query<InsightsView> {
    return this.live(`insights:${firstOfMonth(month)}:${today}`, () =>
      this.insightsOf(month, today),
    );
  }

  /** Counted legs, category types and rates every Insights card reads. */
  private insightInputs() {
    const legs: InsightLeg[] = this.db
      .select({
        accountId: postings.accountId,
        categoryId: postings.categoryId,
        amountMinor: postings.amountMinor,
        currency: postings.currency,
        baseAmountMinor: postings.amountBaseMinor,
        occurredOn: transactions.occurredOn,
      })
      .from(postings)
      .innerJoin(transactions, eq(transactions.id, postings.transactionId))
      .where(and(isNull(transactions.deletedAt), inArray(transactions.status, COUNTED)))
      .all()
      .map((row) => ({
        accountId: row.accountId,
        categoryId: row.categoryId,
        amount: money(row.amountMinor, currency(row.currency)),
        occurredOn: localDate(row.occurredOn),
        baseAmountMinor: row.baseAmountMinor,
      }));
    const categoryInfo = new Map(
      this.db
        .select({
          id: categories.id,
          type: categories.type,
          parentId: categories.parentId,
          deletedAt: categories.deletedAt,
        })
        .from(categories)
        .all()
        .map((c) => [
          c.id,
          { id: c.id, type: c.type as CategoryType, parentId: c.parentId, deleted: !!c.deletedAt },
        ]),
    );
    const rates = this.allRates();
    const firstDay = legs.reduce<LocalDate | null>(
      (min, leg) => (!min || leg.occurredOn < min ? leg.occurredOn : min),
      null,
    );
    const firstMonth = firstDay ? firstOfMonth(firstDay) : null;
    return { legs, categoryInfo, rates, firstMonth };
  }

  private insightsOf(month: LocalDate, today: LocalDate): InsightsView {
    const periods = insightPeriods(month, today);
    const end = periods.current.to;
    const allAccounts = withCardTerms(
      this.db,
      this.db
        .select()
        .from(accounts)
        .where(isNull(accounts.deletedAt))
        .orderBy(asc(accounts.sortOrder), asc(accounts.name))
        .all(),
    );
    const { legs, categoryInfo, rates, firstMonth } = this.insightInputs();
    // Archived accounts count only while they still had money that day.
    const worthAt = (day: LocalDate) =>
      netWorth(
        balancesAt(legs, allAccounts, day).filter(
          (b) => !b.account.archived || b.balance.amountMinor !== 0,
        ),
        ratesOn(rates, BASE_CURRENCY, day),
      );
    const previousMonth = shiftMonth(periods.current.from, -1);
    const toBase = (value: Money) => {
      if (value.currency === BASE_CURRENCY) return value.amountMinor;
      const rate = ratesOn(rates, BASE_CURRENCY, end).get(value.currency);
      return rate ? convert(value, rate).amountMinor : 0;
    };
    const open = allAccounts.filter((a) => !a.archived);
    const investments = open.filter((a) => a.type === 'investment');
    const yearStart = localDate(`${end.slice(0, 4)}-01-01`);
    const cards = open.filter((a) => a.type === 'credit_card');
    const statuses = periods.isCurrent
      ? cards.flatMap((card) => {
          const status = this.cardStatusOf(card.id, today);
          return status
            ? [{ account: card, toPay: status.toPay, dueOn: status.statement.dueOn } as CardToPay]
            : [];
        })
      : [];
    const unpaid = statuses.filter((c) => c.toPay.amountMinor > 0);
    const hasPrevious = !!firstMonth && firstMonth <= previousMonth;
    return {
      isCurrent: periods.isCurrent,
      period: periods.current,
      previousPeriod: periods.previous,
      firstMonth,
      netWorth: worthAt(end),
      previousNetWorth: hasPrevious ? worthAt(lastDayOf(previousMonth)).total : null,
      history: monthEnds(end, 12, firstMonth).map((day) => ({ day, total: worthAt(day).total })),
      investments: {
        unrealized: periods.isCurrent
          ? money(
              investments.reduce(
                (sum, a) => sum + toBase(this.investmentOf(a.id)?.gain ?? money(0, a.currency)),
                0,
              ),
              BASE_CURRENCY,
            )
          : null,
        realizedThisYear: money(
          investments.reduce(
            (sum, a) =>
              sum +
              toBase(
                money(realizedBetween(this.postedTransactions(a.id), yearStart, end), a.currency),
              ),
            0,
          ),
          BASE_CURRENCY,
        ),
      },
      cards: {
        count: cards.length,
        toPay: periods.isCurrent
          ? money(
              unpaid.reduce((sum, c) => sum + toBase(c.toPay), 0),
              BASE_CURRENCY,
            )
          : null,
        dueOn: unpaid.reduce<LocalDate | null>(
          (min, c) => (!min || c.dueOn < min ? c.dueOn : min),
          null,
        ),
      },
      totals: periodTotals(legs, periods.current, categoryInfo, rates),
      previousTotals: hasPrevious
        ? periodTotals(legs, periods.previous, categoryInfo, rates)
        : null,
      expenseShares: categoryShares(legs, periods.current, 'expense', categoryInfo, rates),
      incomeShares: categoryShares(legs, periods.current, 'income', categoryInfo, rates),
      original: this.originalOf(legs, periods, categoryInfo, rates, hasPrevious),
      upcoming: periods.isCurrent
        ? this.withPaymentNumbers(
            upcoming(
              this.scheduledThrough(addDays(today, UPCOMING_DAYS - 1)),
              statuses,
              today,
              rates,
            ),
          )
        : null,
    };
  }

  /** Flow 8 E: the period per currency, in each currency (Original). */
  private originalOf(
    legs: InsightLeg[],
    periods: ReturnType<typeof insightPeriods>,
    categoryInfo: Map<string, CategoryInfo>,
    rates: DatedRate[],
    hasPrevious: boolean,
  ): InsightsView['original'] {
    const now = nativeTotals(legs, periods.current, categoryInfo);
    const before = hasPrevious ? nativeTotals(legs, periods.previous, categoryInfo) : null;
    const currencies = [...now.keys()].sort((a, b) =>
      a === BASE_CURRENCY ? -1 : b === BASE_CURRENCY ? 1 : a.localeCompare(b),
    );
    const per = <T>(make: (code: CurrencyCode) => T) =>
      Object.fromEntries(currencies.map((code) => [code, make(code)]));
    return {
      currencies,
      totals: Object.fromEntries(now),
      previousTotals: before ? Object.fromEntries(before) : null,
      expenseShares: per((code) =>
        categoryShares(legs, periods.current, 'expense', categoryInfo, rates, code),
      ),
      incomeShares: per((code) =>
        categoryShares(legs, periods.current, 'income', categoryInfo, rates, code),
      ),
    };
  }

  /** Loan rows read "payment 25 of 60": paid so far plus their place among the scheduled ones. */
  private withPaymentNumbers<T extends { items: UpcomingItem[] }>(plan: T): T {
    const loans = new Map<string, LoanView | null>();
    const items = plan.items.map((item) => {
      const loanId =
        item.kind === 'entry' && item.entry.kind === 'loan_payment' && item.entry.toAccount?.id;
      if (item.kind !== 'entry' || !loanId) return item;
      if (!loans.has(loanId)) loans.set(loanId, this.loanOf(loanId));
      const loan = loans.get(loanId);
      const index = loan?.payments
        .filter((p) => p.status === 'scheduled')
        .findIndex((p) => p.id === item.entry.id);
      if (!loan || index === undefined || index < 0) return item;
      return {
        ...item,
        payment: { number: loan.paid + index + 1, total: loan.terms.totalPayments ?? null },
      };
    });
    return { ...plan, items };
  }

  /** Scheduled entries on or before `day`, oldest first (overdue ones included). */
  private scheduledThrough(day: LocalDate): DayEntry[] {
    const rows = this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.status, 'scheduled'),
          lte(transactions.occurredOn, day),
          isNull(transactions.deletedAt),
          inArray(transactions.kind, DAY_LIST_KINDS),
        ),
      )
      .orderBy(asc(transactions.occurredOn), asc(transactions.occurredAt), asc(transactions.seq))
      .all();
    return this.toEntries(rows);
  }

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

/** Money lent (Flow 5 G): lent in (opening, Lent from, Lend more), principal back, interest. */
function lendingTotals(txs: readonly Transaction[], accountId: string, code: CurrencyCode) {
  let lent = 0;
  let repaid = 0;
  let interest = 0;
  for (const t of txs) {
    for (const p of t.postings) {
      const mine = p.ref.type === 'account' && p.ref.id === accountId;
      if (mine && p.amount.amountMinor > 0) lent += p.amount.amountMinor;
      if (mine && p.amount.amountMinor < 0 && t.kind === 'lending_repayment') {
        repaid -= p.amount.amountMinor;
      }
      if (t.kind === 'lending_repayment' && p.role === 'interest') interest -= p.amount.amountMinor;
    }
  }
  return { lent: money(lent, code), repaid: money(repaid, code), interest: money(interest, code) };
}
