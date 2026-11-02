import { type CurrencyCode, type Money, convert, currency, money } from '../money';
import type { LocalDate } from '../time';
import { type DatedRate, rateOn } from './rates';

/** R2: MXN by default. Changing it (Flow 9) comes later. */
export const BASE_CURRENCY: CurrencyCode = currency('MXN');

/** One posting on an income or expense category, as stored. */
export type CategoryLeg = {
  readonly categoryType: 'income' | 'expense';
  readonly amount: Money;
  /** The entry's day: a foreign amount converts at that day's rate. */
  readonly occurredOn: LocalDate;
  /** Stored base amount, when known; otherwise converted here. */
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
 * Derived values). A foreign leg converts at its day's rate (the newest on or before it; manual
 * beats Banxico). Without one, a later rate stands in and the total is approximate; with no rate
 * at all the leg is left out, also approximate.
 */
export function monthTotals(
  legs: readonly CategoryLeg[],
  rates: readonly DatedRate[],
): MonthTotals {
  let income = 0;
  let expenses = 0;
  let approximate = false;

  for (const leg of legs) {
    const converted = baseAmount(leg, rates);
    if (!converted?.exact) approximate = true;
    if (!converted) continue;
    const base = converted.minor;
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

/**
 * A leg in the base currency: as is, its stored base amount, or converted at its day's rate.
 * Not exact when only a later rate exists; null with no rate at all.
 */
export function baseAmount(
  leg: Pick<CategoryLeg, 'amount' | 'occurredOn' | 'baseAmountMinor'>,
  rates: readonly DatedRate[],
): { minor: number; exact: boolean } | null {
  if (leg.amount.currency === BASE_CURRENCY) return { minor: leg.amount.amountMinor, exact: true };
  if (leg.baseAmountMinor !== null) return { minor: leg.baseAmountMinor, exact: true };
  const found = rateOn(rates, leg.amount.currency, BASE_CURRENCY, leg.occurredOn);
  return found ? { minor: convert(leg.amount, found.rate).amountMinor, exact: found.exact } : null;
}
