import { ACCOUNTS, MXN, USD, anAccount, mxn, usd } from '@/testing/fixtures';

import { netWorth } from './net-worth';

const bbva = anAccount();
const wise = anAccount({ id: ACCOUNTS.wiseUsd, name: 'Wise', currency: USD });
const card = anAccount({ id: 'acc-card', name: 'BBVA Oro', type: 'credit_card' });
const loan = anAccount({ id: 'acc-loan', name: 'Crédito Auto', type: 'loan' });

describe('netWorth (Flow 5 A)', () => {
  test('assets − debt in MXN, groups in their fixed order with subtotals', () => {
    const rates = new Map([[USD, { base: USD, quote: MXN, rate: '18.55' }]]);
    const result = netWorth(
      [
        { account: card, balance: mxn(-32480) },
        { account: bbva, balance: mxn(61480) },
        { account: wise, balance: usd(2000) },
        { account: loan, balance: mxn(-274000) },
      ],
      rates,
    );
    expect(result.assets).toEqual(mxn(61480 + 37100));
    expect(result.debt).toEqual(mxn(-306480));
    expect(result.total).toEqual(mxn(61480 + 37100 - 306480));
    expect(result.approximate).toBe(false);
    expect(result.groups.map((g) => [g.key, g.subtotal])).toEqual([
      ['cash_bank', mxn(98580)],
      ['credit_cards', mxn(-32480)],
      ['loans', mxn(-274000)],
    ]);
    expect(result.groups[0]!.rows[1]!.inBase).toEqual(mxn(37100));
  });

  test('a foreign balance without a rate is left out and marks it approximate', () => {
    const result = netWorth(
      [
        { account: bbva, balance: mxn(1000) },
        { account: wise, balance: usd(2000) },
      ],
      new Map(),
    );
    expect(result.total).toEqual(mxn(1000));
    expect(result.approximate).toBe(true);
    expect(result.groups[0]!.rows[1]!.inBase).toBeNull();
  });

  test('a zero foreign balance needs no rate', () => {
    const result = netWorth([{ account: wise, balance: usd(0) }], new Map());
    expect(result.approximate).toBe(false);
    expect(result.total).toEqual(mxn(0));
  });
});
