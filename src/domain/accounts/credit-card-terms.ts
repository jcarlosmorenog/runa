import { DomainError } from '../errors';
import type { Money } from '../money';
import type { LocalDate } from '../time/local-date';

/** A credit card's statement terms (Data model · CREDIT_CARD_TERMS). Part of the account. */
export type CreditCardTerms = {
  readonly creditLimit: Money | null;
  /** Cut day, 1–31; short months use their last day. */
  readonly statementDay: number;
  /** Payment due day, 1–31. */
  readonly dueDay: number;
  /** Last 4 digits, shown as ••• 4471. */
  readonly last4: string | null;
  /** What a statement asks for, when the user typed it (Flow 1 · Credit card, Flow 5 D · Edit). */
  readonly statementOverride: Money | null;
  /** The cut date of the statement the override is for; other statements are calculated. */
  readonly statementOverrideFor: LocalDate | null;
};

const LAST4 = /^\d{4}$/;

/** Throws DomainError when a day or the last 4 digits are out of range. */
export function assertCardTerms(terms: CreditCardTerms): void {
  for (const [field, day] of [
    ['statementDay', terms.statementDay],
    ['dueDay', terms.dueDay],
  ] as const) {
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      throw new DomainError('invalid_day', `${field} must be a day from 1 to 31, got ${day}`);
    }
  }
  if (terms.last4 !== null && !LAST4.test(terms.last4)) {
    throw new DomainError('invalid_last4', 'last4 must be 4 digits');
  }
}
