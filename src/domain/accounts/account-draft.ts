import { type CurrencyCode, type Money, negate } from '../money';
import type { Account } from './account';
import type { CreditCardTerms } from './credit-card-terms';

/** What the Cash & Bank and Credit card forms create (Flow 1 setup, Flow 5 B). */
export type AccountDraftKind = 'cash_bank' | 'credit_card';

/** A new account as typed in its form, with today's balance. */
export type AccountDraft = {
  readonly id: string;
  /** Id of its opening-balance transaction, fixed up front so saving can safely run twice. */
  readonly openingId: string;
  readonly kind: AccountDraftKind;
  readonly name: string;
  readonly institution: string | null;
  readonly currency: CurrencyCode;
  /** Today's balance; for a card, what is owed (both ≥ 0). */
  readonly balance: Money;
  readonly color: string;
  readonly cardTerms: CreditCardTerms | null;
};

type DraftAccountType = 'cash' | 'bank' | 'credit_card';

function accountType({
  kind,
  institution,
}: Pick<AccountDraft, 'kind' | 'institution'>): DraftAccountType {
  if (kind === 'credit_card') return 'credit_card';
  return institution?.trim() ? 'bank' : 'cash';
}

const ICONS: Readonly<Record<DraftAccountType, string>> = {
  cash: 'banknote',
  bank: 'landmark',
  credit_card: 'credit-card',
};

/** Lucide icon for a new account: cash without a bank, a bank, or a card. */
export function accountDraftIcon(draft: Pick<AccountDraft, 'kind' | 'institution'>): string {
  return ICONS[accountType(draft)];
}

export function toAccount(draft: AccountDraft, sortOrder: number): Account {
  return {
    id: draft.id,
    name: draft.name.trim(),
    type: accountType(draft),
    currency: draft.currency,
    institution: draft.institution?.trim() || null,
    cardTerms: draft.kind === 'credit_card' ? draft.cardTerms : null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    icon: accountDraftIcon(draft),
    color: draft.color,
    archived: false,
    sortOrder,
  };
}

/** The signed opening balance: what a card owes is negative. */
export function openingBalanceOf(draft: AccountDraft): Money {
  return draft.kind === 'credit_card' ? negate(draft.balance) : draft.balance;
}
