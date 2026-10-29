import { currency, money } from '@/domain/money';

import { MINUS, formatAmount, spokenAmount } from './money';

const MXN = currency('MXN');
const JPY = currency('JPY');
const KWD = currency('KWD');

describe('formatAmount', () => {
  test.each([
    [2555765, '+25,557.65'],
    [-1864235, `${MINUS}18,642.35`],
    [5, '+0.05'],
    [-100, `${MINUS}1.00`],
    [123456789012, '+1,234,567,890.12'],
  ])('%i MXN centavos → %s', (minor, expected) => {
    expect(formatAmount(money(minor, MXN))).toBe(expected);
  });

  test('zero has no sign', () => {
    expect(formatAmount(money(0, MXN))).toBe('0.00');
  });

  test('negativeOnly drops the plus', () => {
    expect(formatAmount(money(120000, MXN), 'negativeOnly')).toBe('1,200.00');
    expect(formatAmount(money(-120000, MXN), 'negativeOnly')).toBe(`${MINUS}1,200.00`);
  });

  test('follows the currency minor units', () => {
    expect(formatAmount(money(1500, JPY))).toBe('+1,500');
    expect(formatAmount(money(1234, KWD))).toBe('+1.234');
  });

  test('stays exact at the largest safe integer', () => {
    expect(formatAmount(money(Number.MAX_SAFE_INTEGER, MXN))).toBe('+90,071,992,547,409.91');
  });
});

describe('spokenAmount', () => {
  test('names the currency in the app language', () => {
    expect(spokenAmount(money(-25000, MXN), 'en')).toBe('-250.00 Mexican pesos');
    expect(spokenAmount(money(120000, currency('USD')), 'es-MX')).toBe(
      '1,200.00 dólares estadounidenses',
    );
  });
});
