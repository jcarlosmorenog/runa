import { DomainError } from '../errors';
import { type CurrencyCode, minorUnits } from './currency';
import { Dec, type DecimalValue } from './decimal';
import { type Money, money } from './money';

/**
 * The one place a computed decimal (FX, interest, VAT, splits) becomes Money.
 * Rounds once to the currency's minor unit, ties away from zero.
 */
export function roundToMinor(major: DecimalValue | string, currency: CurrencyCode): Money {
  const minor = new Dec(major)
    .times(new Dec(10).pow(minorUnits(currency)))
    .toDecimalPlaces(0, Dec.ROUND_HALF_UP);
  if (!minor.isFinite()) {
    throw new DomainError('invalid_amount', `Cannot round ${minor.toString()} to money`);
  }
  return money(minor.toNumber(), currency);
}
