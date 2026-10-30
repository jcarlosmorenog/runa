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
  mxn,
} from '@/testing/fixtures';

import { duplicateTransaction } from './duplicate-transaction';
import { recordEntry } from './record-entry';
import { type UpdateTransactionInput, updateTransaction } from './update-transaction';

const TODAY = localDate('2026-10-14');

async function setup() {
  const repos = createInMemoryRepositories();
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
  await repos.categories.saveCategory(
    aCategory({ id: 'lbl-transfer', name: 'Transfer', type: 'movement', seedKey: 'transfer' }),
  );
  const deps = { ...repos, ids: new SequentialIds('txn'), calendar: new FakeCalendar(TODAY) };
  const original = await recordEntry(deps, {
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: 'Tacos',
    day: TODAY,
  });
  const update = (input: Partial<UpdateTransactionInput> = {}) =>
    updateTransaction(deps, {
      id: original.id,
      change: {
        kind: 'expense',
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.food,
        amount: mxn(250),
      },
      description: 'Tacos',
      day: TODAY,
      time: { hours: 9, minutes: 41 },
      status: 'cleared',
      ...input,
    });
  return { deps, repos, original, update };
}

describe('updateTransaction (Flow 2 D)', () => {
  test('keeps id and TXN number; new amount, date, time and status', async () => {
    const { repos, original, update } = await setup();
    const saved = await update({
      change: {
        kind: 'expense',
        accountId: ACCOUNTS.cash,
        categoryId: CATEGORIES.food,
        amount: mxn(300),
      },
      day: localDate('2026-10-13'),
      time: { hours: 20, minutes: 5 },
      status: 'pending',
      description: '  Tacos El Güero ',
    });
    expect(saved).toMatchObject({
      id: original.id,
      seq: original.seq,
      occurredOn: '2026-10-13',
      occurredAt: Date.parse('2026-10-13T20:05:00Z'),
      status: 'pending',
      description: 'Tacos El Güero',
    });
    expect(saved.postings.map((p) => p.amount)).toEqual([mxn(-300), mxn(300)]);
    expect(await repos.transactions.getTransaction(original.id)).toEqual(saved);
  });

  test('Expense → Transfer becomes a move with the automatic label (Flow 3 E)', async () => {
    const { update } = await setup();
    const saved = await update({
      change: {
        kind: 'transfer',
        fromAccountId: ACCOUNTS.bbva,
        toAccountId: ACCOUNTS.cash,
        amount: mxn(250),
      },
    });
    expect(saved).toMatchObject({ kind: 'transfer', labelCategoryId: 'lbl-transfer' });
  });

  test('moving it to a future day schedules it', async () => {
    const { update } = await setup();
    expect((await update({ day: localDate('2026-10-20') })).status).toBe('scheduled');
  });

  test('an unknown id fails', async () => {
    const { update } = await setup();
    await expect(update({ id: 'nope' })).rejects.toMatchObject({ code: 'unknown_transaction' });
  });
});

describe('duplicateTransaction (long press → Duplicate to today)', () => {
  test('a new cleared copy today with a new number', async () => {
    const { deps, repos, original, update } = await setup();
    await update({ day: localDate('2026-10-01'), status: 'pending' });
    const copy = await duplicateTransaction(deps, original.id);
    expect(copy).toMatchObject({
      occurredOn: '2026-10-14',
      status: 'cleared',
      description: 'Tacos',
      seq: (original.seq ?? 0) + 1,
    });
    expect(copy.id).not.toBe(original.id);
    expect(copy.postings).toEqual(original.postings);
    expect(await repos.transactions.getTransaction(original.id)).toMatchObject({
      occurredOn: '2026-10-01',
    });
  });
});
