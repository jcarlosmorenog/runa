import { type CurrencyCode, type Money, minorUnits, roundToMinor } from '@/domain/money';

import { formatAmount } from './money';

/**
 * Cleans what the decimal pad typed: digits, one decimal point (a comma counts as one), at most
 * the currency's minor digits. No minus sign: the Expense/Income tab decides the sign.
 */
export function sanitizeAmountInput(text: string, currency: CurrencyCode): string {
  const digits = minorUnits(currency);
  const [whole = '', ...rest] = text
    .replace(/,/g, '.')
    .replace(/[^\d.]/g, '')
    .split('.');
  const trimmed = whole.replace(/^0+(?=\d)/, '');
  if (rest.length === 0 || digits === 0) return trimmed;
  return `${trimmed || '0'}.${rest.join('').slice(0, digits)}`;
}

/** The typed amount as Money, or null while nothing is typed. Exact: no rounding happens. */
export function parseAmountInput(text: string, currency: CurrencyCode): Money | null {
  const clean = sanitizeAmountInput(text, currency);
  if (clean === '') return null;
  return roundToMinor(clean.endsWith('.') ? clean.slice(0, -1) : clean, currency);
}

/** Money as the amount field shows it while editing: `1184.50`, no sign or grouping. */
export function amountInputText(value: Money): string {
  return formatAmount(value, 'negativeOnly').replace(/[,−]/g, '');
}
