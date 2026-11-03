import type { Account } from '../accounts/account';
import type { LoanTerms } from '../accounts/loan-terms';
import type { Category, CategoryType } from '../categories/category';
import type { CardStatus } from '../finance/card-statement';
import type { MonthTotals } from '../finance/month-to-date';
import type { NetWorth } from '../finance/net-worth';
import type { DatedRate } from '../finance/rates';
import type { ValueChange } from '../finance/value-history';
import type { DayEntry } from '../ledger/day-entry';
import type { CategoryShare, Period, UpcomingItem } from '../insights/insights';
import type { Holding } from '../ledger/investment';
import type { Transaction } from '../ledger/transaction';
import type { CurrencyCode, FxRate, Money } from '../money';
import type { Schedule } from '../schedules/schedule';
import type { LocalDate } from '../time/local-date';

export type Unsubscribe = () => void;

/** A read that can be awaited once or watched: `observe` calls back with fresh values after every write. */
export interface Query<T> {
  get(): Promise<T>;
  observe(listener: (value: T) => void): Unsubscribe;
}

/** The Net balance card (R8): the 1st of the month through the selected day, in the base currency. */
export type MonthToDate = {
  readonly from: LocalDate;
  readonly to: LocalDate;
  readonly income: Money;
  readonly expenses: Money;
  /** income − expenses. */
  readonly net: Money;
  /** True when a foreign amount used a rate from another day, or had no rate yet (shown as ≈). */
  readonly approximate: boolean;
};

/** An account's detail header (Flow 5 C). */
export type AccountDetail = AccountBalance & {
  /** The day of its opening balance, if it has one. */
  readonly openedOn: LocalDate | null;
  /** Any entry besides the opening balance: currency locks, and Archive replaces Delete. */
  readonly hasEntries: boolean;
};

/** Money in and out of one account this month (Flow 5 C strip). */
export type AccountMonth = {
  readonly from: LocalDate;
  readonly to: LocalDate;
  readonly in: Money;
  readonly out: Money;
};

export type AccountBalance = {
  readonly account: Account;
  /** Sum of cleared and pending postings; negative on a card means money owed. */
  readonly balance: Money;
};

/**
 * Read models for the Ledger. Adapters re-run them after every write so screens stay live, and
 * return the same Query object for the same arguments (safe to call during render).
 */
export interface LedgerQueries {
  /** Expenses, income and moves between accounts on a day, newest first. */
  dayEntries(day: LocalDate): Query<DayEntry[]>;
  /** Scheduled entries on or before `today`, oldest first: the To confirm banner and list (Flow 4 A). */
  dueEntries(today: LocalDate): Query<DayEntry[]>;
  /** A series with all its occurrences, skipped ones included, oldest first; null once deleted. */
  series(scheduleId: string): Query<SeriesView | null>;
  /** A loan with what is owed and its payments (Flow 5 A row, E detail); null for other accounts. */
  loan(accountId: string): Query<LoanView | null>;
  /** An investment's value, holdings, cash, gain since cost and revaluations (Flow 5 F). */
  investment(accountId: string): Query<InvestmentView | null>;
  /** Flow 5 G: an asset's value, history and sale, archived or not; null for other accounts. */
  asset(accountId: string): Query<AssetView | null>;
  /** Every live series with its occurrences, oldest first (Settings → Recurring, Flow 4 F). */
  allSeries(): Query<SeriesView[]>;
  monthToDate(day: LocalDate): Query<MonthToDate>;
  /** One transaction for the Edit sheet and when it was last edited; null once deleted. */
  transaction(id: string): Query<StoredTransaction | null>;
  /** Visible categories of a type, in list order (pickers, the transfer label). */
  categories(type: CategoryType): Query<Category[]>;
  /** Every live category of a type, hidden ones included (the Categories screen). */
  allCategories(type: CategoryType): Query<Category[]>;
  /** Per category id: entries using it, and its total this month in the base currency. */
  categoryUsage(today: LocalDate): Query<Readonly<Record<string, CategoryUsage>>>;
  /** Entries of a type whose category was deleted, newest first (Flow 7 F). */
  uncategorized(type: 'expense' | 'income'): Query<DayEntry[]>;
  /** Open accounts in list order, with their balances. */
  accountBalances(): Query<AccountBalance[]>;
  /** Net worth in the base currency, by Accounts tab group (Flow 5 A), at the newest rates up to `day`. */
  netWorth(day: LocalDate): Query<NetWorth>;
  /** Archived accounts with their (zero) balances, in list order. */
  archivedAccounts(): Query<AccountBalance[]>;
  /** One account, archived or not; null once deleted. */
  account(id: string): Query<AccountDetail | null>;
  /** The account's entries and adjustments, newest first; scheduled ones included. */
  accountEntries(accountId: string): Query<DayEntry[]>;
  /** A credit card's statement, To pay and due badge on `day` (R13); null for other accounts. */
  cardStatus(accountId: string, day: LocalDate): Query<CardStatus | null>;
  /** In and out of the account from the 1st of `day`'s month to `day`. */
  accountMonth(accountId: string, day: LocalDate): Query<AccountMonth>;
  /** Most recently used categories of a type, latest first (category picker "Recent"). */
  recentCategoryIds(type: 'expense' | 'income', limit: number): Query<string[]>;
  /** The account of the latest manual expense or income: quick add preselects it. */
  lastUsedAccountId(): Query<string | null>;
  /** Where this account last sent money: the transfer form's default To (Flow 3 A). */
  lastTransferTargetId(fromAccountId: string): Query<string | null>;
  /** Every stored exchange rate, newest day first; manual before Banxico on the same day. */
  rates(): Query<DatedRate[]>;
  /** Newest cached Banxico rate between two currencies, either direction; null offline-only. */
  referenceRate(base: CurrencyCode, quote: CurrencyCode): Query<ReferenceRate | null>;
  /** Flow 8 · Insights for the month of `month` as of `today`, in the base currency. */
  insights(month: LocalDate, today: LocalDate): Query<InsightsView>;
  /** Flow 8 C: one parent category in a month; null when it isn't an expense / income category. */
  categoryInsight(
    categoryId: string,
    month: LocalDate,
    today: LocalDate,
  ): Query<CategoryInsightView | null>;
  /** Entries with changes not synced yet, newest first (Flow 9 H · Waiting changes). */
  unsyncedEntries(): Query<DayEntry[]>;
  /** Posted day-list entries from `from` to `to`, newest first (Flow 8 drill-downs). */
  periodEntries(from: LocalDate, to: LocalDate): Query<DayEntry[]>;
}

/** Flow 8 · Insights: worth, this month, by category and what's coming. */
export type InsightsView = {
  readonly isCurrent: boolean;
  /** 1st–today (current month) or the full month; previous = the same days or the full month. */
  readonly period: Period;
  readonly previousPeriod: Period;
  /** The first month with any entry; null on an empty ledger. */
  readonly firstMonth: LocalDate | null;
  /** At the end of the period. */
  readonly netWorth: NetWorth;
  /** Net worth at the end of the previous month; null before the first month. */
  readonly previousNetWorth: Money | null;
  /** Month-end net worth for up to 12 months, oldest first, ending at the period end. */
  readonly history: readonly { readonly day: LocalDate; readonly total: Money }[];
  /** Unrealized gain today (current month only) and gains realized this year to the period end. */
  readonly investments: { readonly unrealized: Money | null; readonly realizedThisYear: Money };
  /** Credit cards: To pay and the nearest due day (current month only). */
  readonly cards: {
    readonly count: number;
    readonly toPay: Money | null;
    readonly dueOn: LocalDate | null;
  };
  readonly totals: MonthTotals;
  /** null when the previous period is before the first month ("— first month"). */
  readonly previousTotals: MonthTotals | null;
  readonly expenseShares: readonly CategoryShare[];
  readonly incomeShares: readonly CategoryShare[];
  /** Next 30 days (current month only). */
  readonly upcoming: { readonly items: readonly UpcomingItem[]; readonly setAside: Money } | null;
  /** Flow 8 E: This month and By category per currency, unconverted (Original). */
  readonly original: {
    /** Currencies with income or expenses this period (base first). */
    readonly currencies: readonly CurrencyCode[];
    readonly totals: Readonly<Record<string, MonthTotals>>;
    readonly previousTotals: Readonly<Record<string, MonthTotals>> | null;
    readonly expenseShares: Readonly<Record<string, readonly CategoryShare[]>>;
    readonly incomeShares: Readonly<Record<string, readonly CategoryShare[]>>;
  };
};

/** Flow 8 C · Category detail. */
export type CategoryInsightView = {
  readonly type: 'expense' | 'income';
  readonly period: Period;
  readonly previousPeriod: Period;
  readonly total: Money;
  /** null before the first month. */
  readonly previousTotal: Money | null;
  /** Up to 6 months ending at this one, oldest first, never before the first month. */
  readonly months: readonly { readonly month: LocalDate; readonly total: Money }[];
  /** Subcategories; the parent's own entries keep the parent's id. */
  readonly subcategories: readonly CategoryShare[];
};

/** A loan as the Accounts row and Loan detail show it (Flow 5 A, E). */
export type LoanView = {
  readonly account: Account;
  readonly terms: LoanTerms;
  /** Remaining principal, positive. */
  readonly owed: Money;
  /** Its payments in Runa (posted, skipped and scheduled), oldest first. */
  readonly payments: DayEntry[];
  /** Extra payments to principal (S11), outside the series, oldest first. */
  readonly extras: DayEntry[];
  /** Payments still scheduled. */
  readonly left: number;
  /** Payments made: before Runa plus posted in Runa. */
  readonly paid: number;
  readonly next: DayEntry | null;
};

export type InvestmentHolding = Holding & { readonly value: Money; readonly gain: Money };

export type InvestmentView = {
  readonly account: Account;
  readonly trackBy: 'holdings' | 'total';
  /** The account's balance = cash + holdings at their last price. */
  readonly value: Money;
  readonly holdings: InvestmentHolding[];
  readonly cash: Money;
  /** Unrealized gain since cost: holdings at price − their cost; or all revaluations (total). */
  readonly gain: Money;
  /** gain ÷ cost, e.g. 0.109; null without a cost. */
  readonly gainShare: number | null;
  readonly lastRevaluedOn: LocalDate | null;
  /** Newest first: the day, the value after it, and the change. */
  readonly revaluations: {
    id: string;
    occurredOn: LocalDate;
    valueAfter: Money;
    difference: Money;
  }[];
};

/** Flow 5 G · What is it worth (my estimate)? */
export type AssetView = {
  readonly account: Account;
  readonly value: Money;
  readonly lastRevaluedOn: LocalDate | null;
  /** Newest first: how it started (opening or purchase), its revaluations and its sale. */
  readonly history: ValueChange[];
  /** Sold / closed: the day, what came in and where (null when nothing did), the difference. */
  readonly sale: {
    readonly id: string;
    readonly occurredOn: LocalDate;
    readonly received: Money;
    readonly into: Pick<Account, 'id' | 'name'> | null;
    readonly difference: Money;
  } | null;
  /** Money lent: everything lent, the principal repaid, and the interest received with it. */
  readonly lending: {
    readonly lent: Money;
    readonly repaid: Money;
    readonly interest: Money;
  } | null;
};

export type SeriesView = { readonly schedule: Schedule; readonly entries: DayEntry[] };

export type CategoryUsage = { readonly entries: number; readonly monthTotal: Money };

export type StoredTransaction = { readonly transaction: Transaction; readonly updatedAt: number };

/** A cached reference rate and the day it is for. */
export type ReferenceRate = FxRate & { readonly date: LocalDate };

export type { DayEntry };
