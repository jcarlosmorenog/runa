import { type Money, minorUnits } from '@/domain/money';

import type { AppLanguage } from '../i18n/locale';

/** U+2212, the typographic minus the mocks use (−250.00). */
export const MINUS = '−';

export type AmountSign = 'exceptZero' | 'negativeOnly';

/**
 * Digits only, no currency: `1,234.56`. en and es-MX both group with commas and use a point
 * (Flow 2 rules). Zero never carries a sign.
 */
export function formatAmount(value: Money, sign: AmountSign = 'exceptZero'): string {
  const { whole, fraction } = splitMinor(value);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const number = fraction ? `${grouped}.${fraction}` : grouped;
  if (value.amountMinor < 0) return `${MINUS}${number}`;
  if (value.amountMinor > 0 && sign === 'exceptZero') return `+${number}`;
  return number;
}

/** A limit as the mocks write it: whole units when there are no cents (`80,000`). */
export function formatWholeAmount(value: Money): string {
  return formatAmount(value, 'negativeOnly').replace(/\.0+$/, '');
}

/** What VoiceOver reads: the currency as words, never letter by letter ("-250.00 Mexican pesos"). */
export function spokenAmount(value: Money, language: AppLanguage): string {
  const { whole, fraction } = splitMinor(value);
  const digits = fraction.length;
  const literal = `${value.amountMinor < 0 ? '-' : ''}${whole}${digits ? `.${fraction}` : ''}`;
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: value.currency,
    currencyDisplay: 'name',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(literal as Intl.StringNumericLiteral);
}

/** Absolute value as decimal strings, straight from the integer minor units (no float math). */
function splitMinor(value: Money): { whole: string; fraction: string } {
  const digits = minorUnits(value.currency);
  const padded = String(Math.abs(value.amountMinor)).padStart(digits + 1, '0');
  const cut = padded.length - digits;
  return { whole: padded.slice(0, cut), fraction: padded.slice(cut) };
}
