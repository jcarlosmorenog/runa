import { DomainError } from '../errors';
import { type CurrencyCode, minorUnits } from './currency';
import { Dec, type DecimalValue } from './decimal';

/** An amount in integer minor units (centavos, cents) of one currency. Never a float. */
export type Money = {
  readonly amountMinor: number;
  readonly currency: CurrencyCode;
};

export function money(amountMinor: number, currency: CurrencyCode): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new DomainError(
      'invalid_amount',
      `Money must be a safe integer of minor units, got ${amountMinor}`,
    );
  }
  // Normalize -0 so equal amounts compare equal.
  return { amountMinor: amountMinor === 0 ? 0 : amountMinor, currency };
}

export function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new DomainError('currency_mismatch', `Cannot combine ${a.currency} with ${b.currency}`);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function negate(a: Money): Money {
  return money(-a.amountMinor, a.currency);
}

export function assertPositive(a: Money, field: string): void {
  if (a.amountMinor <= 0) {
    throw new DomainError('invalid_amount', `${field} must be greater than zero`);
  }
}

/** Exact major-unit value (e.g. 18420.00 MXN) for decimal math. */
export function toMajor(a: Money): DecimalValue {
  return new Dec(a.amountMinor).div(new Dec(10).pow(minorUnits(a.currency)));
}
