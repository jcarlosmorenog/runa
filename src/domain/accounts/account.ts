import type { CurrencyCode } from '../money';
import type { AssetTerms } from './asset-terms';
import type { InvestmentTerms } from './investment-terms';
import type { CreditCardTerms } from './credit-card-terms';
import type { LoanTerms } from './loan-terms';

export const ACCOUNT_TYPES = [
  'cash',
  'bank',
  'credit_card',
  'loan',
  'investment',
  'asset',
  'receivable',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Balance-sheet side, derived from the type. */
export type AccountClass = 'asset' | 'liability';

const LIABILITIES: ReadonlySet<AccountType> = new Set(['credit_card', 'loan']);

export function accountClass(type: AccountType): AccountClass {
  return LIABILITIES.has(type) ? 'liability' : 'asset';
}

/** Something the user owns or owes. One currency per account (R7). */
export type Account = {
  readonly id: string;
  readonly name: string;
  readonly type: AccountType;
  readonly currency: CurrencyCode;
  /** Bank or issuer, optional (Flow 1 · Cash & Bank). */
  readonly institution: string | null;
  /** Credit cards only; null for every other type. */
  readonly cardTerms: CreditCardTerms | null;
  /** Loans only; null for every other type. */
  readonly loanTerms: LoanTerms | null;
  /** Assets only; null for every other type. */
  readonly assetTerms: AssetTerms | null;
  /** Investments only; null for every other type. */
  readonly investmentTerms: InvestmentTerms | null;
  /** Lucide icon name (ADR-0002). */
  readonly icon: string;
  /** Color token key from ui/tokens, never a literal color. */
  readonly color: string;
  readonly archived: boolean;
  readonly sortOrder: number;
};
