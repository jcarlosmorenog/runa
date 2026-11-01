import type { Account, CreditCardTerms } from '../accounts';
import { type CurrencyCode, type Money, add, money, negate } from '../money';

/** Flow 1 local setup, in order. Face ID (step 1 in the design) joins with App lock. */
export const SETUP_STEPS = ['currency', 'categories', 'accounts', 'done'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** The two kinds setup offers; loans, investments and assets come later from Accounts. */
export type SetupAccountKind = 'cash_bank' | 'credit_card';

/** An account added in step "accounts", saved for real only on Finish. */
export type SetupAccount = {
  readonly id: string;
  /** Id of its opening-balance transaction, fixed up front so Finish can safely run twice. */
  readonly openingId: string;
  readonly kind: SetupAccountKind;
  readonly name: string;
  readonly institution: string | null;
  readonly currency: CurrencyCode;
  /** Today's balance; for a card, what is owed (both ≥ 0). */
  readonly balance: Money;
  readonly color: string;
  readonly cardTerms: CreditCardTerms | null;
};

/** Everything setup has collected so far: kept on the device so it reopens at the same step. */
export type SetupProgress = {
  readonly step: SetupStep;
  readonly baseCurrency: CurrencyCode;
  /** Seed keys unchecked in step "categories". */
  readonly skip: readonly string[];
  readonly accounts: readonly SetupAccount[];
};

export function initialSetupProgress(baseCurrency: CurrencyCode): SetupProgress {
  return { step: 'currency', baseCurrency, skip: [], accounts: [] };
}

type SetupAccountType = 'cash' | 'bank' | 'credit_card';

function accountType({
  kind,
  institution,
}: Pick<SetupAccount, 'kind' | 'institution'>): SetupAccountType {
  if (kind === 'credit_card') return 'credit_card';
  return institution?.trim() ? 'bank' : 'cash';
}

const ICONS: Readonly<Record<SetupAccountType, string>> = {
  cash: 'banknote',
  bank: 'landmark',
  credit_card: 'credit-card',
};

/** Lucide icon for an account in setup: cash without a bank, a bank, or a card. */
export function setupAccountIcon(account: Pick<SetupAccount, 'kind' | 'institution'>): string {
  return ICONS[accountType(account)];
}

export function toAccount(account: SetupAccount, sortOrder: number): Account {
  return {
    id: account.id,
    name: account.name.trim(),
    type: accountType(account),
    currency: account.currency,
    institution: account.institution?.trim() || null,
    cardTerms: account.kind === 'credit_card' ? account.cardTerms : null,
    icon: setupAccountIcon(account),
    color: account.color,
    archived: false,
    sortOrder,
  };
}

/** The signed opening balance: what a card owes is negative. */
export function openingBalanceOf(account: SetupAccount): Money {
  return account.kind === 'credit_card' ? negate(account.balance) : account.balance;
}

/** Starting net worth per currency, in the order currencies first appear. */
export function netWorthByCurrency(accounts: readonly SetupAccount[]): Money[] {
  const totals = new Map<CurrencyCode, Money>();
  for (const account of accounts) {
    const total = totals.get(account.currency) ?? money(0, account.currency);
    totals.set(account.currency, add(total, openingBalanceOf(account)));
  }
  return [...totals.values()];
}
