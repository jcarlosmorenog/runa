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
