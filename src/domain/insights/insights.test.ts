import { ACCOUNTS, anAccount, mxn, usd } from '@/testing/fixtures';

import type { DayEntry } from '../ledger';
import { localDate } from '../time';
import {
  type InsightLeg,
  categoryShares,
  categoryTotals,
  insightPeriods,
  monthEnds,
  netWorthAt,
  periodTotals,
  shiftMonth,
  subcategoryShares,
  upcoming,
} from './insights';

const d = localDate;
const leg = (
  occurredOn: string,
  amount: ReturnType<typeof mxn>,
  side: { accountId?: string; categoryId?: string },
): InsightLeg => ({
  accountId: side.accountId ?? null,
  categoryId: side.categoryId ?? null,
  amount,
  occurredOn: d(occurredOn),
  baseAmountMinor: null,
});
/** An expense: the account −amount, the category +amount. */
const expense = (day: string, amount: number, categoryId: string) => [
  leg(day, mxn(-amount), { accountId: ACCOUNTS.bbva }),
  leg(day, mxn(amount), { categoryId }),
];
const income = (day: string, amount: number, categoryId: string) => [
  leg(day, mxn(amount), { accountId: ACCOUNTS.bbva }),
  leg(day, mxn(-amount), { categoryId }),
];

const CATEGORIES = new Map([
  ['food', { id: 'food', type: 'expense' as const, parentId: null, deleted: false }],
  ['groceries', { id: 'groceries', type: 'expense' as const, parentId: null, deleted: false }],
  [
    'supermarket',
    { id: 'supermarket', type: 'expense' as const, parentId: 'groceries', deleted: false },
  ],
  ['gone', { id: 'gone', type: 'expense' as const, parentId: null, deleted: true }],
  ['salary', { id: 'salary', type: 'income' as const, parentId: null, deleted: false }],
  ['transfer', { id: 'transfer', type: 'movement' as const, parentId: null, deleted: false }],
]);

describe('Insights (Flow 8)', () => {
  test('periods: the current month vs the same days of last month; a past month in full', () => {
    expect(insightPeriods(d('2026-10-05'), d('2026-10-19'))).toEqual({
      isCurrent: true,
      current: { from: d('2026-10-01'), to: d('2026-10-19') },
      previous: { from: d('2026-09-01'), to: d('2026-09-19') },
    });
    expect(insightPeriods(d('2026-03-31'), d('2026-03-31')).previous.to).toBe('2026-02-28');
    expect(insightPeriods(d('2026-09-10'), d('2026-10-19'))).toEqual({
      isCurrent: false,
      current: { from: d('2026-09-01'), to: d('2026-09-30') },
      previous: { from: d('2026-08-01'), to: d('2026-08-31') },
    });
    expect(shiftMonth(d('2026-01-01'), -1)).toBe('2025-12-01');
  });

  test('net worth at a month end; 12 month-ends never before the first month', () => {
    const accounts = [anAccount({ id: ACCOUNTS.bbva })];
    const legs = [
      leg('2026-08-01', mxn(10000), { accountId: ACCOUNTS.bbva }),
      ...expense('2026-09-15', 2000, 'food'),
    ];
    expect(netWorthAt(legs, accounts, [], d('2026-08-31')).total).toEqual(mxn(10000));
    expect(netWorthAt(legs, accounts, [], d('2026-09-30')).total).toEqual(mxn(8000));
    expect(monthEnds(d('2026-10-19'), 12, d('2026-08-01'))).toEqual([
      d('2026-08-31'),
      d('2026-09-30'),
      d('2026-10-19'),
    ]);
  });

  test('This month = Net balance (R8): movements never count', () => {
    const legs = [
      ...income('2026-10-01', 22000, 'salary'),
      ...expense('2026-10-02', 250, 'food'),
      leg('2026-10-03', mxn(500), { categoryId: 'transfer' }),
    ];
    const totals = periodTotals(
      legs,
      { from: d('2026-10-01'), to: d('2026-10-19') },
      CATEGORIES,
      [],
    );
    expect(totals).toMatchObject({ income: mxn(22000), expenses: mxn(250), net: mxn(21750) });
  });

  test('By category: subcategories roll up, deleted reads Uncategorized last, shares', () => {
    const legs = [
      ...expense('2026-10-02', 300, 'food'),
      ...expense('2026-10-03', 500, 'supermarket'),
      ...expense('2026-10-04', 100, 'groceries'),
      ...expense('2026-10-05', 1000, 'gone'),
    ];
    const rows = categoryShares(
      legs,
      { from: d('2026-10-01'), to: d('2026-10-31') },
      'expense',
      CATEGORIES,
      [],
    );
    expect(rows.map((r) => [r.categoryId, r.total.amountMinor, Math.round(r.share * 100)])).toEqual(
      [
        ['groceries', 60000, 32],
        ['food', 30000, 16],
        [null, 100000, 53],
      ],
    );
  });

  test("Category detail: subcategories with the parent's own entries; totals per month", () => {
    const legs = [
      ...expense('2026-09-03', 200, 'supermarket'),
      ...expense('2026-10-03', 500, 'supermarket'),
      ...expense('2026-10-04', 100, 'groceries'),
      ...expense('2026-10-05', 300, 'food'),
    ];
    const october = { from: d('2026-10-01'), to: d('2026-10-31') };
    const rows = subcategoryShares(legs, october, 'groceries', CATEGORIES, []);
    expect(rows.map((r) => [r.categoryId, r.total.amountMinor])).toEqual([
      ['supermarket', 50000],
      ['groceries', 10000],
    ]);
    const september = { from: d('2026-09-01'), to: d('2026-09-30') };
    expect(
      categoryTotals(legs, [september, october], 'groceries', CATEGORIES, []).map(
        (m) => m.amountMinor,
      ),
    ).toEqual([20000, 60000]);
    expect(subcategoryShares(legs, october, 'transfer', CATEGORIES, [])).toEqual([]);
  });

  test('Upcoming: card To pay unless a payment is scheduled; Set aside counts outgoing only', () => {
    const entry = (over: Partial<DayEntry>): DayEntry => ({ toAccount: null, ...over }) as DayEntry;
    const today = d('2026-10-19');
    const rent = entry({
      id: 'rent',
      kind: 'expense',
      occurredOn: d('2026-11-01'),
      amount: mxn(-18000),
    });
    const salary = entry({
      id: 'sal',
      kind: 'income',
      occurredOn: d('2026-11-01'),
      amount: mxn(58000),
    });
    const late = entry({
      id: 'net',
      kind: 'expense',
      occurredOn: d('2026-10-15'),
      amount: mxn(-599),
    });
    const far = entry({ id: 'far', kind: 'expense', occurredOn: d('2026-11-30'), amount: mxn(-1) });
    const oro = {
      account: { id: 'oro', name: 'BBVA Oro', currency: mxn(0).currency },
      toPay: mxn(9320),
      dueOn: today,
    };
    const plan = upcoming([late, rent, salary, far], [oro], today, []);
    expect(plan.items.map((i) => (i.kind === 'entry' ? i.entry.id : 'card'))).toEqual([
      'net',
      'card',
      'rent',
      'sal',
    ]);
    expect(plan.items[0]?.overdue).toBe(true);
    expect(plan.setAside).toEqual(mxn(599 + 9320 + 18000));

    const payment = entry({
      id: 'pay',
      kind: 'card_payment',
      occurredOn: today,
      amount: mxn(10000),
      toAccount: { id: 'oro', name: 'BBVA Oro' },
    });
    expect(upcoming([payment], [oro], today, []).setAside).toEqual(mxn(10000));
    expect(upcoming([], [{ ...oro, toPay: usd(0) }], today, []).items).toEqual([]);
  });
});
