import { type Money, money } from '../money';

/** Hidden system accounts. FX Conversion is one per currency: the posting's currency picks it. */
export const SYSTEM_ACCOUNTS = [
  'opening_balance',
  'fx_conversion',
  'uncategorized',
  'balance_adjustment',
  'unrealized_gain_loss',
] as const;
export type SystemAccount = (typeof SYSTEM_ACCOUNTS)[number];

/** Where a posting lands: a user account, an income/expense category, or a system account. */
export type LedgerRef =
  | { readonly type: 'account'; readonly id: string }
  | { readonly type: 'category'; readonly id: string }
  | { readonly type: 'system'; readonly account: SystemAccount };

export const POSTING_ROLES = ['principal', 'interest', 'tax', 'fee'] as const;
export type PostingRole = (typeof POSTING_ROLES)[number];

/** One leg of a transaction. Positive = debit (asset or expense up), negative = credit. */
export type Posting = {
  readonly ref: LedgerRef;
  readonly amount: Money;
  readonly role: PostingRole | null;
};

export const accountRef = (id: string): LedgerRef => ({ type: 'account', id });
export const categoryRef = (id: string): LedgerRef => ({ type: 'category', id });
export const systemRef = (account: SystemAccount): LedgerRef => ({ type: 'system', account });

export function posting(ref: LedgerRef, amount: Money, role: PostingRole | null = null): Posting {
  return { ref, amount: money(amount.amountMinor, amount.currency), role };
}
