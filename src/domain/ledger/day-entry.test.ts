import { ACCOUNTS, CATEGORIES, aTransaction, mxn, usd } from '@/testing/fixtures';

import { buildTransaction } from './builders';
import { toDayEntry } from './day-entry';

const NAMES: Record<string, string> = {
  [ACCOUNTS.bbva]: 'BBVA Débito',
  [ACCOUNTS.cash]: 'Efectivo',
  [ACCOUNTS.wiseUsd]: 'Wise',
};
const LOOKS = {
  [CATEGORIES.food]: { id: CATEGORIES.food, name: 'Food', icon: 'utensils', color: 'orange' },
  'cat-transfer': { id: 'cat-transfer', name: 'Transfer', icon: 'arrow-left-right', color: 'gray' },
};
const lookup = {
  account: (id: string) => (NAMES[id] ? { id, name: NAMES[id] } : undefined),
  category: (id: string) => LOOKS[id as keyof typeof LOOKS],
  schedule: (id: string) =>
    id === 'sch-rent'
      ? { recurrence: { frequency: 'monthly' as const }, amountVaries: false }
      : undefined,
};

describe('toDayEntry', () => {
  test('S2 expense: signed account amount and its category', () => {
    const t = aTransaction(
      buildTransaction('expense', {
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.food,
        amount: mxn(250),
      }),
      { seq: 7 },
    );
    expect(toDayEntry(t, lookup)).toMatchObject({
      seq: 7,
      amount: mxn(-250),
      account: { name: 'BBVA Débito' },
      toAccount: null,
      category: { name: 'Food' },
      fee: null,
    });
  });

  test('S6 transfer with fee: From → To, amount moved, fee, label', () => {
    const t = aTransaction(
      buildTransaction('transfer', {
        fromAccountId: ACCOUNTS.bbva,
        toAccountId: ACCOUNTS.cash,
        amount: mxn(2000),
        fee: { amount: mxn(30), categoryId: CATEGORIES.fees },
      }),
      { labelCategoryId: 'cat-transfer' },
    );
    expect(toDayEntry(t, lookup)).toMatchObject({
      amount: mxn(2000),
      account: { name: 'BBVA Débito' },
      toAccount: { name: 'Efectivo' },
      category: { name: 'Transfer' },
      fee: mxn(30),
      sent: null,
    });
  });

  test('S9 exchange: amount = received, sent and rate kept', () => {
    const t = aTransaction(
      buildTransaction('exchange', {
        fromAccountId: ACCOUNTS.wiseUsd,
        toAccountId: ACCOUNTS.bbva,
        sent: usd(1000),
        received: mxn(18420),
      }),
    );
    expect(toDayEntry(t, lookup)).toMatchObject({
      amount: mxn(18420),
      sent: usd(1000),
      account: { name: 'Wise' },
      toAccount: { name: 'BBVA Débito' },
      fxRate: { rate: '18.42' },
      category: null,
    });
  });

  test('an occurrence of a series carries its cadence', () => {
    const draft = buildTransaction('expense', {
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(18000),
    });
    expect(toDayEntry(aTransaction(draft), lookup).repeat).toBeNull();
    expect(toDayEntry(aTransaction(draft, { scheduleId: 'sch-rent' }), lookup).repeat).toEqual({
      frequency: 'monthly',
    });
  });
});
