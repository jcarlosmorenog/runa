import type { Account } from '../accounts/account';
import type { Category } from '../categories/category';
import type { TransactionKind, TransactionStatus } from '../ledger/transaction';
import type { Money } from '../money';
import type { LocalDate } from '../time/local-date';

export type Unsubscribe = () => void;

/** A read that can be awaited once or watched: `observe` calls back with fresh values after every write. */
export interface Query<T> {
  get(): Promise<T>;
  observe(listener: (value: T) => void): Unsubscribe;
}

/** One row of the Ledger day list (Flow 2 C). */
export type DayEntry = {
  readonly id: string;
  readonly seq: number;
  readonly kind: TransactionKind;
  readonly status: TransactionStatus;
  readonly occurredAt: number;
  readonly description: string;
  /** In the account's own currency, signed from the account's side: money out is negative. */
  readonly amount: Money;
  readonly account: Pick<Account, 'id' | 'name'>;
  /** null = Uncategorized (its category was deleted). */
  readonly category: Pick<Category, 'id' | 'name' | 'icon' | 'color'> | null;
};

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
  /** Expenses and income on a day, newest first. Transfers join with Flow 3. */
  dayEntries(day: LocalDate): Query<DayEntry[]>;
  monthToDate(day: LocalDate): Query<MonthToDate>;
  /** Open accounts in list order, with their balances. */
  accountBalances(): Query<AccountBalance[]>;
  /** Most recently used categories of a type, latest first (category picker "Recent"). */
  recentCategoryIds(type: 'expense' | 'income', limit: number): Query<string[]>;
  /** The account of the latest manual expense or income: quick add preselects it. */
  lastUsedAccountId(): Query<string | null>;
}
