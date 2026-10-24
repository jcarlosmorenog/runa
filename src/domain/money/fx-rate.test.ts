import { currency } from './currency';
import { convert, deriveRate } from './fx-rate';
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
