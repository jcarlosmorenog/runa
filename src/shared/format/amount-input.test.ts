import { currency } from '@/domain/money';
import { mxn } from '@/testing/fixtures';

import { amountInputText, parseAmountInput, sanitizeAmountInput } from './amount-input';

const MXN = currency('MXN');
const JPY = currency('JPY');

describe('sanitizeAmountInput', () => {
  test.each([
    ['250', '250'],
    ['250.5', '250.5'],
    ['250,50', '250.50'],
    ['250.567', '250.56'],
    ['1.2.3', '1.23'],
    ['-12a', '12'],
    ['007', '7'],
    ['.5', '0.5'],
    ['', ''],
  ])('%j → %j', (typed, clean) => {
    expect(sanitizeAmountInput(typed, MXN)).toBe(clean);
  });

  test('a currency without decimals takes no point', () => {
    expect(sanitizeAmountInput('1500.5', JPY)).toBe('1500');
  });
});

describe('parseAmountInput', () => {
  test('exact minor units', () => {
    expect(parseAmountInput('1184.5', MXN)).toEqual(mxn('1184.50'));
    expect(parseAmountInput('250.', MXN)).toEqual(mxn(250));
    expect(parseAmountInput('0', MXN)).toEqual(mxn(0));
  });

  test('nothing typed is null; a lone point is zero', () => {
    expect(parseAmountInput('', MXN)).toBeNull();
    expect(sanitizeAmountInput('.', MXN)).toBe('0.');
    expect(parseAmountInput('.', MXN)).toEqual(mxn(0));
  });
});

test('amountInputText drops sign and grouping', () => {
  expect(amountInputText(mxn('-12345.5'))).toBe('12345.50');
  expect(amountInputText(mxn(0))).toBe('0.00');
});
