import { currency, minorUnits } from './currency';
import { Dec } from './decimal';
import { add, money, negate, subtract, toMajor } from './money';
import { roundToMinor } from './rounding';

const MXN = currency('MXN');
const USD = currency('USD');
const JPY = currency('JPY');
const KWD = currency('KWD');

describe('currency', () => {
  test.each(['mxn', 'MX', 'MXNN', '', '123'])('rejects "%s"', (code) => {
    expect(() => currency(code)).toThrow(expect.objectContaining({ code: 'invalid_currency' }));
  });

  test('minor units follow ISO 4217', () => {
    expect(minorUnits(MXN)).toBe(2);
    expect(minorUnits(JPY)).toBe(0);
    expect(minorUnits(KWD)).toBe(3);
  });
});

describe('money', () => {
  test.each([0.5, 250.75, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects %p minor units',
    (amount) => {
      expect(() => money(amount, MXN)).toThrow(expect.objectContaining({ code: 'invalid_amount' }));
    },
  );

  test('adds and subtracts in the same currency', () => {
    expect(add(money(25000, MXN), money(3000, MXN))).toEqual(money(28000, MXN));
    expect(subtract(money(25000, MXN), money(3000, MXN))).toEqual(money(22000, MXN));
  });

  test('refuses to mix currencies', () => {
    expect(() => add(money(100, MXN), money(100, USD))).toThrow(
      expect.objectContaining({ code: 'currency_mismatch' }),
    );
  });

  test('negating zero stays zero (no -0)', () => {
    expect(Object.is(negate(money(0, MXN)).amountMinor, 0)).toBe(true);
  });

  test('toMajor is exact', () => {
    expect(toMajor(money(1842000, MXN)).toFixed()).toBe('18420');
    expect(toMajor(money(5, MXN)).toFixed()).toBe('0.05');
    expect(toMajor(money(1500, JPY)).toFixed()).toBe('1500');
  });
});

describe('roundToMinor (the one shared rounding function)', () => {
  test.each([
    ['1.005', MXN, 101],
    ['1.004', MXN, 100],
    ['-1.005', MXN, -101],
    ['100.5', JPY, 101],
    ['1.0005', KWD, 1001],
  ])('%s %s → %i minor units (ties away from zero)', (major, cur, expected) => {
    expect(roundToMinor(major, cur)).toEqual(money(expected, cur));
  });

  test('no float drift: 0.1 + 0.2 in decimal is exactly 0.30', () => {
    expect(roundToMinor(new Dec('0.1').plus('0.2'), MXN)).toEqual(money(30, MXN));
  });
});
