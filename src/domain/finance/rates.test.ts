import { currency } from '../money';
import { localDate } from '../time';
import { type DatedRate, assertManualRate, parseRate, rateOn, ratesOn } from './rates';

const USD = currency('USD');
const MXN = currency('MXN');
const rate = (date: string, value: string, source: DatedRate['source'] = 'banxico'): DatedRate => ({
  date: localDate(date),
  base: USD,
  quote: MXN,
  rate: value,
  source,
});
const DAY = localDate('2026-10-14');

describe('rate of the day (Data model · Invariants 3, Flow 9 C)', () => {
  test('the newest on or before the day; manual replaces Banxico on the same day', () => {
    const rates = [
      rate('2026-10-13', '18.10'),
      rate('2026-10-14', '18.55'),
      rate('2026-10-14', '18.40', 'manual'),
    ];
    expect(rateOn(rates, USD, MXN, DAY)).toEqual({
      rate: { base: USD, quote: MXN, rate: '18.40' },
      exact: true,
    });
    expect(rateOn(rates, USD, MXN, localDate('2026-10-13'))?.rate.rate).toBe('18.10');
  });

  test('either way round; before the first rate, the earliest later one is approximate', () => {
    const found = rateOn([rate('2026-10-20', '20')], MXN, USD, DAY);
    expect(found).toEqual({ rate: { base: MXN, quote: USD, rate: '0.05' }, exact: false });
    expect(rateOn([], USD, MXN, DAY)).toBeNull();
  });

  test('ratesOn keeps only rates known by that day', () => {
    const rates = [rate('2026-10-13', '18.10'), rate('2026-10-20', '19')];
    expect(ratesOn(rates, MXN, DAY).get(USD)?.rate).toBe('18.10');
    expect(ratesOn(rates, MXN, localDate('2026-10-01')).size).toBe(0);
  });

  test('a manual rate: positive, two currencies, today or earlier', () => {
    expect(parseRate('18,40')).toBe('18.4');
    expect(parseRate('0')).toBeNull();
    expect(parseRate('abc')).toBeNull();
    expect(() => assertManualRate(rate('2026-10-15', '18.4', 'manual'), DAY)).toThrow(
      expect.objectContaining({ code: 'invalid_date' }),
    );
    expect(() =>
      assertManualRate({ ...rate('2026-10-14', '1', 'manual'), base: MXN }, DAY),
    ).toThrow(expect.objectContaining({ code: 'invalid_rate' }));
  });
});
