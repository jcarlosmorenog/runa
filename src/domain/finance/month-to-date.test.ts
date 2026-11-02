import { mxn, usd } from '@/testing/fixtures';

import { currency, negate } from '../money';
import { localDate } from '../time';
import { type CategoryLeg, monthTotals } from './month-to-date';
import type { DatedRate } from './rates';

const USD = currency('USD');
const MXN = currency('MXN');
const DAY = localDate('2026-10-14');
const expense = (amount: CategoryLeg['amount'], baseAmountMinor: number | null = null) => ({
  categoryType: 'expense' as const,
  amount,
  occurredOn: DAY,
  baseAmountMinor,
});
const income = (amount: CategoryLeg['amount'], baseAmountMinor: number | null = null) => ({
  categoryType: 'income' as const,
  amount: negate(amount),
  occurredOn: DAY,
  baseAmountMinor: baseAmountMinor === null ? null : -baseAmountMinor,
});
const rate = (date: string, value: string, source: DatedRate['source'] = 'banxico'): DatedRate => ({
  date: localDate(date),
  base: USD,
  quote: MXN,
  rate: value,
  source,
});

describe('monthTotals', () => {
  test('income − expenses in MXN (Flow 2 mock: +44,200.00 − 18,642.35)', () => {
    const totals = monthTotals([income(mxn(44200)), expense(mxn('18642.35'))], []);
    expect(totals).toEqual({
      income: mxn(44200),
      expenses: mxn('18642.35'),
      net: mxn('25557.65'),
      approximate: false,
    });
  });

  test('a USD leg with that day’s rate is exact', () => {
    const totals = monthTotals([income(usd(3500), 6475000)], []);
    expect(totals.income).toEqual(mxn(64750));
    expect(totals.approximate).toBe(false);
  });

  test('S8: a USD salary converts at its day’s rate; a manual rate beats Banxico that day', () => {
    const totals = monthTotals(
      [income(usd(3500))],
      [
        rate('2026-10-13', '18.10'),
        rate('2026-10-14', '18.55'),
        rate('2026-10-14', '18.40', 'manual'),
      ],
    );
    expect(totals).toMatchObject({ income: mxn(64400), approximate: false });
  });

  test('a rate up to 3 days old is exact (weekend, holiday Monday); older or later is ≈', () => {
    expect(monthTotals([income(usd(100))], [rate('2026-10-11', '18.00')])).toMatchObject({
      income: mxn(1800),
      approximate: false,
    });
    expect(monthTotals([income(usd(100))], [rate('2026-10-10', '18.00')])).toMatchObject({
      income: mxn(1800),
      approximate: true,
    });
    expect(monthTotals([income(usd(3500))], [rate('2026-10-20', '18.50')])).toMatchObject({
      income: mxn(64750),
      approximate: true,
    });
  });

  test('with no rate at all the leg is left out, still approximate', () => {
    const totals = monthTotals([income(usd(3500)), expense(mxn(250))], []);
    expect(totals.net).toEqual(negate(mxn(250)));
    expect(totals.approximate).toBe(true);
  });

  test('a refund on an income category raises income; nothing gives zero', () => {
    expect(monthTotals([income(mxn(120))], []).income).toEqual(mxn(120));
    expect(monthTotals([], []).net).toEqual(mxn(0));
  });
});
