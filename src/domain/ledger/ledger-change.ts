import type { Money } from '../money';

/** An expense or income: one account, one category (Flow 2 B). */
export type EntryFields = {
  kind: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  /** In the account's currency. */
  amount: Money;
};

/** A move between accounts (Flow 3). The accounts pick transfer, card payment or exchange. */
export type MoveFields = {
  kind: 'transfer';
  fromAccountId: string;
  toAccountId: string;
  /** In the From currency: the amount moved, or "You send" on an exchange. */
  amount: Money;
  /** Exchanges only: "You receive", in the To currency. */
  received?: Money;
  /** In the From currency, recorded as an expense in Fees (R3). */
  fee?: Money;
  /** A movement category; undefined = the automatic label for the shape. */
  labelCategoryId?: string | null;
};

export type LedgerChange = EntryFields | MoveFields;
