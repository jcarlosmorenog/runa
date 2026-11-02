import type { LocalDate } from '../time';

/**
 * One trade in an investment account (Flow 5 F, S5). Quantity and price are decimal strings
 * (fractional shares, prices with more than 2 decimals); money amounts are minor units.
 */
export type Trade = {
  /** Uppercase ticker: NVDA. */
  readonly symbol: string;
  /** Positive = bought (or held at opening), negative = sold. */
  readonly quantity: string;
  /** Price per unit in the account's currency; it also becomes the holding's last price. */
  readonly price: string;
  /** Cost basis added in minor units (quantity × price on a buy; avg cost × quantity at opening). */
  readonly costMinor: number;
};

/** A price update for a holding (Revalue, Flow 5 F). */
export type PriceUpdate = { readonly symbol: string; readonly price: string };

/** What an investment transaction does to the holdings (Data model · HOLDING, derived). */
export type InvestmentDetail = {
  readonly trades: readonly Trade[];
  readonly prices: readonly PriceUpdate[];
};

/** A holding as of today, folded from its account's transactions. */
export type Holding = {
  readonly symbol: string;
  readonly quantity: string;
  readonly costMinor: number;
  readonly price: string;
  readonly pricedOn: LocalDate;
};
