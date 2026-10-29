import { type CurrencyCode, type FxRate, type Money, convert, currency, money } from '../money';

/** R2: MXN by default. Changing it (Flow 9) comes later. */
export const BASE_CURRENCY: CurrencyCode = currency('MXN');

/** One posting on an income or expense category, as stored. */
export type CategoryLeg = {
  readonly categoryType: 'income' | 'expense';
  readonly amount: Money;
  /** In the base currency at that day's Banxico rate, once known. */
  readonly baseAmountMinor: number | null;
};

export type MonthTotals = {
  readonly income: Money;
  readonly expenses: Money;
  readonly net: Money;
  readonly approximate: boolean;
};

/**
 * Net balance = − Σ postings on income + expense categories, in the base currency (Data model ·
 * Derived values). A foreign leg without that day's rate uses the latest known one and marks the
 * total approximate; with no rate at all it is left out, also approximate.
 */
export function monthTotals(
  legs: readonly CategoryLeg[],
  latestRates: ReadonlyMap<CurrencyCode, FxRate>,
): MonthTotals {
  let income = 0;
  let expenses = 0;
  let approximate = false;

  for (const leg of legs) {
    let base: number;
    if (leg.amount.currency === BASE_CURRENCY) {
      base = leg.amount.amountMinor;
    } else if (leg.baseAmountMinor !== null) {
      base = leg.baseAmountMinor;
    } else {
      approximate = true;
      const rate = latestRates.get(leg.amount.currency);
      if (!rate) continue;
      base = convert(leg.amount, rate).amountMinor;
    }
    // Income categories are credited (negative), expense categories debited (positive).
    if (leg.categoryType === 'income') income -= base;
    else expenses += base;
  }

  return {
    income: money(income, BASE_CURRENCY),
    expenses: money(expenses, BASE_CURRENCY),
    net: money(income - expenses, BASE_CURRENCY),
    approximate,
  };
}
