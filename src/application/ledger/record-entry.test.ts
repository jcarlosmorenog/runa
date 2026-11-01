import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { createInMemoryRepositories } from '@/testing/fakes/in-memory-repositories';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  anAccount,
  mxn,
  usd,
} from '@/testing/fixtures';

import { deleteEntry, restoreEntry } from './delete-entry';
import { type RecordEntryInput, recordEntry } from './record-entry';

async function setup() {
  const repos = createInMemoryRepositories();
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  await repos.accounts.saveAccount(
    anAccount({
      id: 'acc-card',
      name: 'BBVA Oro',
      type: 'credit_card',
      cardTerms: {
        creditLimit: mxn(80000),
        statementDay: 28,
        dueDay: 19,
        last4: null,
        statementOverride: null,
        statementOverrideFor: null,
      },
    }),
  );
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
  const deps = { ...repos, ids: new SequentialIds('txn'), calendar: new FakeCalendar() };
  const record = (input: Partial<RecordEntryInput> = {}) =>
    recordEntry(deps, {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
      description: '  Tacos El Güero ',
      day: localDate('2026-10-14'),
      ...input,
    });
  return { repos, record };
}

describe('recordEntry · MSI (S3)', () => {
  test('TV 12,000 in 12 MSI: posts in full today, first installment on the next statement', async () => {
    const { record } = await setup();
    const saved = await record({ accountId: 'acc-card', amount: mxn(12000), installments: 12 });
    expect(saved.postings.map((p) => p.amount)).toEqual([mxn(-12000), mxn(12000)]);
    expect(saved.installments).toEqual({ months: 12, firstStatement: '2026-10-28' });
  });

  test('only credit card expenses, 2 to 48 months', async () => {
    const { record } = await setup();
    await expect(record({ installments: 12 })).rejects.toMatchObject({
      code: 'invalid_installments',
    });
    await expect(
      record({
        accountId: 'acc-card',
        kind: 'income',
        categoryId: CATEGORIES.salary,
        installments: 3,
      }),
    ).rejects.toMatchObject({ code: 'invalid_installments' });
    await expect(record({ accountId: 'acc-card', installments: 1 })).rejects.toMatchObject({
      code: 'invalid_installments',
    });
  });
});

describe('recordEntry', () => {
  test('S2: a food expense today is cleared, with balanced postings', async () => {
    const { repos, record } = await setup();
    const saved = await record();

    expect(saved).toMatchObject({
      kind: 'expense',
      status: 'cleared',
      description: 'Tacos El Güero',
      occurredOn: '2026-10-14',
      occurredAt: Date.parse('2026-10-14T12:00:00Z'),
      timeZone: 'America/Mexico_City',
      source: 'manual',
      seq: 1,
    });
    expect(saved.postings.map((p) => [p.ref, p.amount.amountMinor])).toEqual([
      [{ type: 'account', id: ACCOUNTS.bbva }, -25000],
      [{ type: 'category', id: CATEGORIES.food }, 25000],
    ]);
    expect(await repos.transactions.getTransaction(saved.id)).toEqual(saved);
  });

  test('S8: USD salary into the USD account', async () => {
    const { record } = await setup();
    const saved = await record({
      kind: 'income',
      accountId: ACCOUNTS.wiseUsd,
      categoryId: CATEGORIES.salary,
      amount: usd(3500),
    });
    expect(saved.postings.map((p) => p.amount)).toEqual([usd(3500), usd(-3500)]);
  });

  test('a future day is saved as scheduled (R4)', async () => {
    const { record } = await setup();
    expect((await record({ day: localDate('2026-10-15') })).status).toBe('scheduled');
    expect((await record({ day: localDate('2026-10-01') })).status).toBe('cleared');
  });

  test.each([
    ['an amount in another currency', { amount: usd(10) }, 'currency_mismatch'],
    ['an income category on an expense', { categoryId: CATEGORIES.salary }, 'invalid_category'],
    ['an unknown account', { accountId: 'nope' }, 'unknown_account'],
    ['a zero amount', { amount: mxn(0) }, 'invalid_amount'],
  ])('rejects %s', async (_, input, code) => {
    const { record } = await setup();
    await expect(record(input)).rejects.toMatchObject({ code });
  });

  test('delete then undo restores the same entry', async () => {
    const { repos, record } = await setup();
    const saved = await record();
    await deleteEntry(repos, saved.id);
    expect(await repos.transactions.getTransaction(saved.id)).toBeNull();
    await restoreEntry(repos, saved.id);
    expect(await repos.transactions.getTransaction(saved.id)).toEqual(saved);
  });
});
