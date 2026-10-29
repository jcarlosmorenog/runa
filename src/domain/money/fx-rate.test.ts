import { currency } from './currency';
import { convert, deriveRate, displayRate, invertRate, orientRate, percentApart } from './fx-rate';
import { money } from './money';

const MXN = currency('MXN');
const USD = currency('USD');
const JPY = currency('JPY');

describe('deriveRate (R7: received ÷ sent)', () => {
  test('S9: sent 1,000 USD, received 18,420 MXN → 18.42', () => {
    expect(deriveRate(money(100000, USD), money(1842000, MXN))).toEqual({
      base: 'USD',
      quote: 'MXN',
      rate: '18.42',
    });
  });

  test('uses major units even when minor units differ (USD 2 → JPY 0)', () => {
    expect(deriveRate(money(10000, USD), money(15000, JPY)).rate).toBe('150');
  });

  test('keeps non-terminating rates as decimal strings', () => {
    expect(deriveRate(money(300, USD), money(100, MXN)).rate).toBe(
      '0.3333333333333333333333333333333333',
    );
  });

  test('rejects same currency and non-positive amounts', () => {
    expect(() => deriveRate(money(100, MXN), money(100, MXN))).toThrow(
      expect.objectContaining({ code: 'invalid_fx_rate' }),
    );
    expect(() => deriveRate(money(0, USD), money(100, MXN))).toThrow(
      expect.objectContaining({ code: 'invalid_amount' }),
    );
  });
});

describe('convert', () => {
  test('S8 at a Banxico rate of 18.55: 3,500 USD → 64,925.00 MXN', () => {
    expect(convert(money(350000, USD), { base: USD, quote: MXN, rate: '18.55' })).toEqual(
      money(6492500, MXN),
    );
  });

  test('rounds once to minor units', () => {
    // 0.01 USD × 18.4271 = 0.184271 MXN → 0.18
    expect(convert(money(1, USD), { base: USD, quote: MXN, rate: '18.4271' })).toEqual(
      money(18, MXN),
    );
  });

  test('rejects a rate for another base currency', () => {
    expect(() => convert(money(100, MXN), { base: USD, quote: MXN, rate: '18.42' })).toThrow(
      expect.objectContaining({ code: 'currency_mismatch' }),
    );
  });
});

describe('rate display helpers', () => {
  const usdMxn = { base: currency('USD'), quote: currency('MXN'), rate: '18.42' };

  test('invert and orient', () => {
    expect(invertRate(usdMxn)).toEqual({ base: 'MXN', quote: 'USD', rate: '0.0542888165038' });
    expect(orientRate(invertRate(usdMxn), currency('USD')).rate).toBe('18.42');
    expect(orientRate(usdMxn, currency('USD'))).toBe(usdMxn);
  });

  test('display keeps 2 decimals at or above 1, up to 4 below', () => {
    expect(displayRate(usdMxn)).toBe('18.42');
    expect(displayRate({ ...usdMxn, rate: '18.5' })).toBe('18.50');
    expect(displayRate(invertRate(usdMxn))).toBe('0.0543');
  });

  test('percentApart compares either direction', () => {
    const banxico = { base: currency('USD'), quote: currency('MXN'), rate: '18.55' };
    expect(percentApart(usdMxn, banxico)).toBe(1);
    expect(percentApart({ ...usdMxn, rate: '17.2' }, invertRate(banxico))).toBe(7);
  });
});
