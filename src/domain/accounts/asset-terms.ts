import type { Money } from '../money';
import type { LocalDate } from '../time';

/** Flow 5 B · Asset kinds; lending = money lent (Flow 5 G variant). */
export const ASSET_KINDS = ['vehicle', 'real_estate', 'other', 'lending'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/** An asset's facts (Data model · ASSET_TERMS). Part of the asset account. */
export type AssetTerms = {
  readonly kind: AssetKind;
  /** What it cost, for "Since purchase"; null when unknown. */
  readonly purchasePrice: Money | null;
  readonly acquiredOn: LocalDate | null;
  /** The loan it was bought with (Flow 6); null otherwise. */
  readonly linkedLoanId: string | null;
  /** Money lent only (kind lending); null for other kinds. */
  readonly lending: LendingTerms | null;
};

/** Flow 5 B · Money lent: who owes it, at what yearly rate, and when they plan to repay. */
export type LendingTerms = {
  readonly borrower: string;
  /** Decimal string, "0.1" = 10 % a year; null when it carries no interest. */
  readonly annualRate: string | null;
  readonly expectedRepaymentOn: LocalDate | null;
};
