import { type Money, money } from '../money';

/** Hidden system accounts. FX Conversion is one per currency: the posting's currency picks it. */
export type SystemAccount =
  | 'opening_balance'
  | 'fx_conversion'
  | 'uncategorized'
  | 'balance_adjustment'
  | 'unrealized_gain_loss';

/** Where a posting lands: a user account, an income/expense category, or a system account. */
export type LedgerRef =
  | { readonly type: 'account'; readonly id: string }
  | { readonly type: 'category'; readonly id: string }
  | { readonly type: 'system'; readonly account: SystemAccount };

export type PostingRole = 'principal' | 'interest' | 'tax' | 'fee';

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
