import { type AccountDraft, openingBalanceOf } from '../accounts';
import { type CurrencyCode, type Money, add, money } from '../money';

/** Flow 1 local setup, in order: Face ID (App lock) → Base currency → Categories → Accounts. */
export const SETUP_STEPS = ['face_id', 'currency', 'categories', 'accounts', 'done'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

/** Everything setup has collected so far: kept on the device so it reopens at the same step. */
export type SetupProgress = {
  readonly step: SetupStep;
  readonly baseCurrency: CurrencyCode;
  /** Seed keys unchecked in step "categories". */
  readonly skip: readonly string[];
  readonly accounts: readonly AccountDraft[];
};

export function initialSetupProgress(baseCurrency: CurrencyCode): SetupProgress {
  return { step: 'face_id', baseCurrency, skip: [], accounts: [] };
}

/** Starting net worth per currency, in the order currencies first appear. */
export function netWorthByCurrency(accounts: readonly AccountDraft[]): Money[] {
  const totals = new Map<CurrencyCode, Money>();
  for (const account of accounts) {
    const total = totals.get(account.currency) ?? money(0, account.currency);
    totals.set(account.currency, add(total, openingBalanceOf(account)));
  }
  return [...totals.values()];
}
