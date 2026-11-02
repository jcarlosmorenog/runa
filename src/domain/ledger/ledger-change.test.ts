import { ACCOUNTS, CATEGORIES, aTransaction, mxn, usd } from '@/testing/fixtures';

import { buildTransaction } from './builders';
import { changeOf } from './ledger-change';

describe('changeOf: reads back what was typed', () => {
  test('S2 expense', () => {
    const change = { accountId: ACCOUNTS.bbva, categoryId: CATEGORIES.food, amount: mxn(250) };
    expect(changeOf(aTransaction(buildTransaction('expense', change)))).toEqual({
      kind: 'expense',
      ...change,
    });
  });

  test('S6 transfer with a fee, and its label', () => {
    const t = aTransaction(
      buildTransaction('transfer', {
        fromAccountId: ACCOUNTS.bbva,
        toAccountId: ACCOUNTS.cash,
        amount: mxn(2000),
        fee: { amount: mxn(30), categoryId: CATEGORIES.fees },
      }),
      { labelCategoryId: 'cat-withdrawal' },
    );
    expect(changeOf(t)).toEqual({
      kind: 'transfer',
      fromAccountId: ACCOUNTS.bbva,
      toAccountId: ACCOUNTS.cash,
      amount: mxn(2000),
      fee: mxn(30),
      labelCategoryId: 'cat-withdrawal',
    });
  });

  test('S9 exchange: sent and received', () => {
    const t = aTransaction(
      buildTransaction('exchange', {
        fromAccountId: ACCOUNTS.wiseUsd,
        toAccountId: ACCOUNTS.bbva,
        sent: usd(1000),
        received: mxn(18420),
      }),
    );
    expect(changeOf(t)).toMatchObject({ amount: usd(1000), received: mxn(18420) });
  });

  test('kinds without a form have none', () => {
    const t = aTransaction(
      buildTransaction('opening_balance', { accountId: ACCOUNTS.bbva, balance: mxn(50000) }),
    );
    expect(changeOf(t)).toBeNull();
  });
});
