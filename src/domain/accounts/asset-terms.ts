import type { Money } from '../money';
import type { LocalDate } from '../time';

/** Flow 5 B · Asset kinds. Money lent (lending) comes with Flow 5 G. */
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
};
