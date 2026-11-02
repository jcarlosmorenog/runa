import { DomainError } from '../errors';
import { type CurrencyCode, type FxRate, invertRate } from '../money';
import { Dec } from '../money/decimal';
import { type LocalDate, daysBetween } from '../time';

export type RateSource = 'banxico' | 'manual';

/** A day's rate (Data model · FX_RATE): 1 base = rate quote, e.g. 1 USD = 18.40 MXN. */
export type DatedRate = {
  readonly date: LocalDate;
  readonly base: CurrencyCode;
  readonly quote: CurrencyCode;
  /** Decimal string, never a float. */
  readonly rate: string;
  readonly source: RateSource;
};

/** One pair's rate as `from` → `to`, whichever way it was stored. */
function oriented(rate: DatedRate, from: CurrencyCode, to: CurrencyCode): FxRate | null {
  const fx = { base: rate.base, quote: rate.quote, rate: rate.rate };
  if (rate.base === from && rate.quote === to) return fx;
  if (rate.base === to && rate.quote === from) return invertRate(fx);
  return null;
}

/** Newer days first; on the same day a manual rate replaces Banxico (Flow 9 C). */
const newestFirst = (a: DatedRate, b: DatedRate) =>
  b.date.localeCompare(a.date) || (a.source === b.source ? 0 : a.source === 'manual' ? -1 : 1);

/**
 * Banxico publishes on business days: a Saturday, Sunday or holiday Monday uses Friday's rate.
 * An older one means the day's rate is missing (offline), so conversions are approximate.
 */
export const RATE_FRESH_DAYS = 3;

/**
 * The rate to convert `from` → `to` on `day` (Data model · Invariants 3): the newest one on or
 * before that day. Exact when it is at most RATE_FRESH_DAYS old; an older one, or else the
 * earliest later one, stands in and the result is approximate. null when the pair has no rate.
 */
export function rateOn(
  rates: readonly DatedRate[],
  from: CurrencyCode,
  to: CurrencyCode,
  day: LocalDate,
): { rate: FxRate; exact: boolean } | null {
  const pair = rates
    .map((r) => ({ r, fx: oriented(r, from, to) }))
    .filter((p): p is { r: DatedRate; fx: FxRate } => p.fx !== null)
    .sort((a, b) => newestFirst(a.r, b.r));
  const onOrBefore = pair.find((p) => p.r.date <= day);
  if (onOrBefore) {
    return { rate: onOrBefore.fx, exact: daysBetween(onOrBefore.r.date, day) <= RATE_FRESH_DAYS };
  }
  const later = pair.at(-1);
  return later ? { rate: later.fx, exact: false } : null;
}

/** Per foreign currency, its newest rate into `to` on or before `day` (Net worth uses today's). */
export function ratesOn(
  rates: readonly DatedRate[],
  to: CurrencyCode,
  day: LocalDate,
): Map<CurrencyCode, FxRate> {
  const result = new Map<CurrencyCode, FxRate>();
  const currencies = new Set(rates.flatMap((r) => [r.base, r.quote]));
  for (const from of currencies) {
    if (from === to) continue;
    const found = rateOn(rates, from, to, day);
    // A later rate isn't known yet on `day`.
    if (found && rates.some((r) => r.date <= day && (r.base === from || r.quote === from))) {
      result.set(from, found.rate);
    }
  }
  return result;
}

/** "18.40" typed in the Add rate sheet → a rate string; null when it isn't a positive number. */
export function parseRate(text: string): string | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const rate = new Dec(typed);
  return rate.isPositive() && !rate.isZero() ? rate.toString() : null;
}

/** Throws DomainError when a manual rate can't be saved. */
export function assertManualRate(rate: DatedRate, today: LocalDate): void {
  if (rate.base === rate.quote) {
    throw new DomainError('invalid_rate', 'A rate needs two different currencies');
  }
  if (parseRate(rate.rate) === null) {
    throw new DomainError('invalid_rate', `A rate is a positive number, got ${rate.rate}`);
  }
  if (rate.date > today) {
    throw new DomainError('invalid_date', 'A rate is for today or an earlier day');
  }
}
