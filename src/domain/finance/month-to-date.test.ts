import { mxn, usd } from '@/testing/fixtures';

import { currency, negate } from '../money';
import { type CategoryLeg, monthTotals } from './month-to-date';

const USD = currency('USD');
const expense = (amount: CategoryLeg['amount'], baseAmountMinor: number | null = null) => ({
  categoryType: 'expense' as const,
  amount,
  baseAmountMinor,
});
const income = (amount: CategoryLeg['amount'], baseAmountMinor: number | null = null) => ({
  categoryType: 'income' as const,
  amount: negate(amount),
  baseAmountMinor: baseAmountMinor === null ? null : -baseAmountMinor,
});

describe('monthTotals', () => {
  test('income − expenses in MXN (Flow 2 mock: +44,200.00 − 18,642.35)', () => {
    const totals = monthTotals([income(mxn(44200)), expense(mxn('18642.35'))], new Map());
    expect(totals).toEqual({
      income: mxn(44200),
      expenses: mxn('18642.35'),
      net: mxn('25557.65'),
      approximate: false,
    });
  });

  test('a USD leg with that day’s rate is exact', () => {
    const totals = monthTotals([income(usd(3500), 6475000)], new Map());
    expect(totals.income).toEqual(mxn(64750));
    expect(totals.approximate).toBe(false);
  });

  test('without that day’s rate it uses the latest one and is approximate (S8 offline)', () => {
    const rates = new Map([[USD, { base: USD, quote: currency('MXN'), rate: '18.5' }]]);
    const totals = monthTotals([income(usd(3500))], rates);
    expect(totals.income).toEqual(mxn(64750));
    expect(totals.approximate).toBe(true);
  });

  test('with no rate at all the leg is left out, still approximate', () => {
    const totals = monthTotals([income(usd(3500)), expense(mxn(250))], new Map());
    expect(totals.net).toEqual(negate(mxn(250)));
    expect(totals.approximate).toBe(true);
  });

  test('a refund on an income category raises income; nothing gives zero', () => {
    expect(monthTotals([income(mxn(120))], new Map()).income).toEqual(mxn(120));
    expect(monthTotals([], new Map()).net).toEqual(mxn(0));
  });
});
