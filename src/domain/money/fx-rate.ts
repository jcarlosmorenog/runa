import { DomainError } from '../errors';
import type { CurrencyCode } from './currency';
import { Dec } from './decimal';
import { assertPositive, type Money, toMajor } from './money';
import { roundToMinor } from './rounding';

/** 1 `base` = `rate` `quote`. `rate` is a plain decimal string, never a float. */
export type FxRate = {
  readonly base: CurrencyCode;
  readonly quote: CurrencyCode;
  readonly rate: string;
};

/** R7: the rate the bank actually applied = amount received ÷ amount sent. */
export function deriveRate(sent: Money, received: Money): FxRate {
  if (sent.currency === received.currency) {
    throw new DomainError('invalid_fx_rate', 'An exchange needs two different currencies');
  }
  assertPositive(sent, 'sent');
  assertPositive(received, 'received');
  return {
    base: sent.currency,
    quote: received.currency,
    rate: toMajor(received).div(toMajor(sent)).toFixed(),
  };
}

export function convert(amount: Money, rate: FxRate): Money {
  if (amount.currency !== rate.base) {
    throw new DomainError(
      'currency_mismatch',
      `Rate converts ${rate.base}, got ${amount.currency}`,
    );
  }
  if (!new Dec(rate.rate).isPositive()) {
    throw new DomainError('invalid_fx_rate', `FX rate must be positive, got ${rate.rate}`);
  }
  return roundToMinor(toMajor(amount).times(rate.rate), rate.quote);
}

/** The same rate seen from the other side: 1 USD = 18.42 MXN ⇄ 1 MXN = 0.0542888… USD. */
export function invertRate(rate: FxRate): FxRate {
  return {
    base: rate.quote,
    quote: rate.base,
    rate: new Dec(1).div(rate.rate).toSignificantDigits(12).toFixed(),
  };
}

/** The rate with `base` on the left, inverting if needed (Flow 3 C shows 1 foreign = x MXN). */
export function orientRate(rate: FxRate, base: CurrencyCode): FxRate {
  return rate.base === base ? rate : invertRate(rate);
}

/** How many `rate.quote` per 1 `rate.base`, for display: 2–4 decimals (18.42, 0.0543). */
export function displayRate(rate: FxRate): string {
  const value = new Dec(rate.rate);
  const fixed = value.toFixed(4).replace(/0{1,2}$/, '');
  return value.gte(1) ? value.toFixed(2) : fixed;
}

/** |a − b| ÷ b as a whole percent, both oriented the same way (rate warning, Flow 3 C). */
export function percentApart(rate: FxRate, reference: FxRate): number {
  const ref = orientRate(reference, rate.base);
  return new Dec(rate.rate).minus(ref.rate).abs().div(ref.rate).times(100).round().toNumber();
}
