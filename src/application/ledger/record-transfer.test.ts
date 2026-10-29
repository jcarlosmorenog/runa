import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { createInMemoryRepositories } from '@/testing/fakes/in-memory-repositories';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  anAccount,
  mxn,
  usd,
} from '@/testing/fixtures';

import { type RecordTransferInput, recordTransfer } from './record-transfer';

const CARD = 'acc-card';
const LABELS = {
  transfer: aCategory({
    id: 'lbl-transfer',
    name: 'Transfer',
    type: 'movement',
    seedKey: 'transfer',
  }),
  card: aCategory({
    id: 'lbl-card',
    name: 'Card payment',
    type: 'movement',
    seedKey: 'card_payment',
  }),
  fx: aCategory({
    id: 'lbl-fx',
    name: 'Currency exchange',
    type: 'movement',
    seedKey: 'currency_exchange',
  }),
  savings: aCategory({ id: 'lbl-savings', name: 'Savings', type: 'movement' }),
};

async function setup() {
  const repos = createInMemoryRepositories();
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  await repos.accounts.saveAccount(anAccount({ id: CARD, name: 'BBVA Oro', type: 'credit_card' }));
  for (const category of [...SCENARIO_CATEGORIES, ...Object.values(LABELS)]) {
    await repos.categories.saveCategory(category);
  }
  const deps = { ...repos, ids: new SequentialIds('txn'), calendar: new FakeCalendar() };
  const record = (input: Partial<RecordTransferInput> = {}) =>
    recordTransfer(deps, {
      fromAccountId: ACCOUNTS.bbva,
      toAccountId: ACCOUNTS.cash,
      amount: mxn(2000),
      description: '',
      day: localDate('2026-10-14'),
      ...input,
    });
  return { record };
}

describe('recordTransfer', () => {
  test('S6: cash withdrawal with ATM fee, labelled Transfer', async () => {
    const { record } = await setup();
    const saved = await record({ fee: mxn(30), description: 'ATM withdrawal' });
    expect(saved).toMatchObject({
      kind: 'transfer',
      labelCategoryId: 'lbl-transfer',
      status: 'cleared',
    });
    expect(saved.postings.map((p) => [p.ref, p.amount, p.role])).toEqual([
      [{ type: 'account', id: ACCOUNTS.bbva }, mxn(-2030), null],
      [{ type: 'account', id: ACCOUNTS.cash }, mxn(2000), null],
      [{ type: 'category', id: CATEGORIES.fees }, mxn(30), 'fee'],
    ]);
  });

  test('S7: to a credit card it is a card payment', async () => {
    const { record } = await setup();
    const saved = await record({ toAccountId: CARD, amount: mxn(32480) });
    expect(saved).toMatchObject({ kind: 'card_payment', labelCategoryId: 'lbl-card' });
  });

  test('S9: different currencies make an exchange with the derived rate', async () => {
    const { record } = await setup();
    const saved = await record({
      fromAccountId: ACCOUNTS.wiseUsd,
      toAccountId: ACCOUNTS.bbva,
      amount: usd(1000),
      received: mxn(18420),
    });
    expect(saved).toMatchObject({
      kind: 'exchange',
      labelCategoryId: 'lbl-fx',
      fxRate: { base: 'USD', quote: 'MXN', rate: '18.42' },
    });
  });

  test('a chosen label wins; null leaves it unlabelled', async () => {
    const { record } = await setup();
    expect((await record({ labelCategoryId: 'lbl-savings' })).labelCategoryId).toBe('lbl-savings');
    expect((await record({ labelCategoryId: null })).labelCategoryId).toBeNull();
  });

  test('a future day is scheduled', async () => {
    const { record } = await setup();
    expect((await record({ day: localDate('2026-10-20') })).status).toBe('scheduled');
  });

  test.each([
    ['the same account twice', { toAccountId: ACCOUNTS.bbva }, 'same_account'],
    [
      'an exchange without the received amount',
      { fromAccountId: ACCOUNTS.wiseUsd, amount: usd(10) },
      'currency_mismatch',
    ],
    ['an amount in the wrong currency', { amount: usd(10) }, 'currency_mismatch'],
    ['an expense category as label', { labelCategoryId: CATEGORIES.food }, 'invalid_category'],
  ])('rejects %s', async (_, input, code) => {
    const { record } = await setup();
    await expect(record(input)).rejects.toMatchObject({ code });
  });
});
