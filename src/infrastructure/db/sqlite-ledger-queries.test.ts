import { buildTransaction } from '@/domain/ledger';
import type { Money } from '@/domain/money';
import { type LocalDate, localDate } from '@/domain/time';
import { FakeClock } from '@/testing/fakes/fake-clock';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  aTransaction,
  mxn,
  usd,
} from '@/testing/fixtures';
import { createTestDatabase } from '@/testing/sqlite-test-database';

import { createSqliteRepositories } from '.';
import { fxRates } from './schema';

const TODAY = localDate('2026-10-14');

async function setup() {
  const db = createTestDatabase();
  const repos = createSqliteRepositories(db, {
    clock: new FakeClock(),
    ids: new SequentialIds('id'),
  });
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
  await repos.categories.saveCategory(
    aCategory({ id: 'cat-refunds', name: 'Refunds', type: 'income' }),
  );

  let count = 0;
  const record = ({
    kind = 'expense',
    accountId = ACCOUNTS.bbva,
    categoryId = CATEGORIES.food,
    amount = mxn(250),
    description = '',
    day = TODAY,
  }: Partial<{
    kind: 'expense' | 'income';
    accountId: string;
    categoryId: string;
    amount: Money;
    description: string;
    day: LocalDate;
  }> = {}) => {
    count += 1; // each entry a minute later
    return repos.transactions.saveTransaction(
      aTransaction(buildTransaction(kind, { accountId, categoryId, amount }), {
        id: `txn-${count}`,
        occurredOn: day,
        occurredAt: Date.parse(`${day}T12:00:00Z`) + count * 60_000,
        status: day > TODAY ? 'scheduled' : 'cleared',
        description,
      }),
    );
  };
  return { db, repos, record };
}

describe('SqliteLedgerQueries', () => {
  test('dayEntries: the day’s expenses and income, newest first, signed by account', async () => {
    const { repos, record } = await setup();
    await record({ description: 'Tacos El Güero' });
    await record({
      kind: 'income',
      accountId: ACCOUNTS.wiseUsd,
      categoryId: CATEGORIES.salary,
      amount: usd(1200),
    });
    await record({ day: localDate('2026-10-13') });

    const entries = await repos.ledger.dayEntries(TODAY).get();
    expect(entries.map((e) => [e.kind, e.amount, e.account.name, e.category?.name])).toEqual([
      ['income', usd(1200), 'Wise', 'Salary'],
      ['expense', mxn(-250), 'BBVA Débito', 'Food'],
    ]);
    expect(entries[1]).toMatchObject({
      description: 'Tacos El Güero',
      status: 'cleared',
      category: { icon: 'utensils', color: 'orange' },
    });
  });

  test('dayEntries leaves out deleted entries', async () => {
    const { repos, record } = await setup();
    const saved = await record();
    await repos.transactions.deleteTransaction(saved.id);
    expect(await repos.ledger.dayEntries(TODAY).get()).toEqual([]);
  });

  test('monthToDate: 1st of the month to the day, scheduled and other months excluded', async () => {
    const { repos, record } = await setup();
    await record({ amount: mxn('18642.35') });
    await record({ kind: 'income', categoryId: CATEGORIES.salary, amount: mxn(44200) });
    await record({ kind: 'income', categoryId: 'cat-refunds', amount: mxn(100) });
    await record({ day: localDate('2026-09-30'), amount: mxn(999) });
    await record({ day: localDate('2026-10-20'), amount: mxn(999) }); // scheduled

    expect(await repos.ledger.monthToDate(TODAY).get()).toEqual({
      from: '2026-10-01',
      to: '2026-10-14',
      income: mxn(44300),
      expenses: mxn('18642.35'),
      net: mxn('25657.65'),
      approximate: false,
    });
  });

  test('monthToDate converts USD with the latest rate and marks it approximate', async () => {
    const { db, repos, record } = await setup();
    db.insert(fxRates)
      .values({
        date: '2026-10-10',
        base: 'USD',
        quote: 'MXN',
        rate: '18.5',
        source: 'banxico',
        updatedAt: 0,
      })
      .run();
    await record({
      kind: 'income',
      accountId: ACCOUNTS.wiseUsd,
      categoryId: CATEGORIES.salary,
      amount: usd(3500),
    });
    expect(await repos.ledger.monthToDate(TODAY).get()).toMatchObject({
      income: mxn(64750),
      approximate: true,
    });
  });

  test('observe re-runs after every write', async () => {
    const { repos, record } = await setup();
    const seen: number[] = [];
    const stop = repos.ledger.dayEntries(TODAY).observe((entries) => seen.push(entries.length));

    const saved = await record();
    await record();
    await repos.transactions.deleteTransaction(saved.id);
    stop();
    await record();

    expect(seen).toEqual([1, 2, 1]);
  });

  test('accountBalances: open accounts with cleared and pending postings', async () => {
    const { repos, record } = await setup();
    await record({ amount: mxn(250) });
    await record({ day: localDate('2026-10-20'), amount: mxn(999) }); // scheduled
    const balances = await repos.ledger.accountBalances().get();
    expect(balances.map((b) => [b.account.id, b.balance])).toEqual([
      [ACCOUNTS.bbva, mxn(-250)],
      [ACCOUNTS.cash, mxn(0)],
      [ACCOUNTS.wiseUsd, usd(0)],
    ]);
  });

  test('recentCategoryIds and lastUsedAccountId follow the latest entries', async () => {
    const { repos, record } = await setup();
    expect(await repos.ledger.lastUsedAccountId().get()).toBeNull();

    await record({ kind: 'income', categoryId: 'cat-refunds' });
    await record({ kind: 'income', categoryId: CATEGORIES.salary, accountId: ACCOUNTS.cash });

    expect(await repos.ledger.recentCategoryIds('income', 5).get()).toEqual([
      CATEGORIES.salary,
      'cat-refunds',
    ]);
    expect(await repos.ledger.recentCategoryIds('expense', 5).get()).toEqual([]);
    expect(await repos.ledger.lastUsedAccountId().get()).toBe(ACCOUNTS.cash);
  });
});

test('the same arguments return the same query object', async () => {
  const { repos } = await setup();
  expect(repos.ledger.dayEntries(TODAY)).toBe(repos.ledger.dayEntries(localDate('2026-10-14')));
  expect(repos.ledger.dayEntries(TODAY)).not.toBe(repos.ledger.dayEntries(localDate('2026-10-13')));
});

test('categories(type) is live: a category saved later shows up', async () => {
  const { repos } = await setup();
  const seen: string[][] = [];
  const stop = repos.ledger
    .categories('movement')
    .observe((list) => seen.push(list.map((c) => c.name)));
  expect(await repos.ledger.categories('movement').get()).toEqual([]);
  await repos.categories.saveCategory(aCategory({ id: 'lbl', name: 'Transfer', type: 'movement' }));
  stop();
  expect(seen.at(-1)).toEqual(['Transfer']);
});

test('transaction(id) follows edits and goes null once deleted', async () => {
  const { repos, record } = await setup();
  const saved = await record({ description: 'Tacos' });
  const seen: (string | null)[] = [];
  const stop = repos.ledger
    .transaction(saved.id)
    .observe((v) => seen.push(v?.transaction.description ?? null));
  expect((await repos.ledger.transaction(saved.id).get())?.transaction).toEqual(saved);
  await repos.transactions.saveTransaction({ ...saved, description: 'Tacos El Güero' });
  await repos.transactions.deleteTransaction(saved.id);
  stop();
  expect(seen).toEqual(['Tacos El Güero', null]);
});

describe('categories screen queries (Flow 7)', () => {
  test('a deleted category reads as Uncategorized but still counts in Net balance', async () => {
    const { repos, record } = await setup();
    const saved = await record({ amount: mxn(250) });
    await repos.categories.deleteCategory(CATEGORIES.food);

    const [entry] = await repos.ledger.dayEntries(TODAY).get();
    expect(entry?.category).toBeNull();
    expect((await repos.ledger.uncategorized('expense').get()).map((e) => e.id)).toEqual([
      saved.id,
    ]);
    expect(await repos.ledger.uncategorized('income').get()).toEqual([]);
    expect((await repos.ledger.monthToDate(TODAY).get()).expenses).toEqual(mxn(250));
  });

  test('usage counts entries and this month’s total; allCategories keeps hidden ones', async () => {
    const { repos, record } = await setup();
    await record({ amount: mxn(250) });
    await record({ amount: mxn(100), day: localDate('2026-09-30') });
    const usage = await repos.ledger.categoryUsage(TODAY).get();
    expect(usage[CATEGORIES.food]).toEqual({ entries: 2, monthTotal: mxn(250) });

    await repos.categories.saveCategory({
      ...(await repos.categories.getCategory(CATEGORIES.food))!,
      hidden: true,
    });
    expect((await repos.ledger.allCategories('expense').get()).map((c) => c.id)).toContain(
      CATEGORIES.food,
    );
    expect((await repos.ledger.categories('expense').get()).map((c) => c.id)).not.toContain(
      CATEGORIES.food,
    );
  });
});

describe('insights (Flow 8)', () => {
  test('net worth with last month and a history; this month vs the same days; by category; upcoming', async () => {
    const { repos, record } = await setup();
    await repos.transactions.saveTransaction(
      aTransaction(
        buildTransaction('opening_balance', { accountId: ACCOUNTS.bbva, balance: mxn(10000) }),
        {
          id: 'open',
          occurredOn: localDate('2026-09-01'),
          occurredAt: Date.parse('2026-09-01T12:00:00Z'),
        },
      ),
    );
    await record({ day: localDate('2026-09-10'), amount: mxn(400) });
    await record({
      kind: 'income',
      categoryId: CATEGORIES.salary,
      amount: mxn(2000),
      day: localDate('2026-10-02'),
    });
    await record({ amount: mxn(250), day: localDate('2026-10-05') });
    await record({ description: 'Rent', amount: mxn(1800), day: localDate('2026-10-20') });

    const view = await repos.ledger.insights(TODAY, TODAY).get();
    expect(view).toMatchObject({
      isCurrent: true,
      period: { from: '2026-10-01', to: '2026-10-14' },
      previousPeriod: { from: '2026-09-01', to: '2026-09-14' },
      firstMonth: '2026-09-01',
      previousNetWorth: mxn(9600),
    });
    expect(view.netWorth.total).toEqual(mxn(11350));
    expect(view.history.map((p) => [p.day, p.total.amountMinor])).toEqual([
      ['2026-09-30', 960000],
      ['2026-10-14', 1135000],
    ]);
    expect(view.totals).toMatchObject({ income: mxn(2000), expenses: mxn(250), net: mxn(1750) });
    expect(view.previousTotals).toMatchObject({ expenses: mxn(400) });
    expect(view.expenseShares).toEqual([
      { categoryId: CATEGORIES.food, total: mxn(250), share: 1 },
    ]);
    expect(view.upcoming?.items.map((i) => i.day)).toEqual(['2026-10-20']);
    expect(view.upcoming?.setAside).toEqual(mxn(1800));

    const september = await repos.ledger.insights(localDate('2026-09-15'), TODAY).get();
    expect(september).toMatchObject({
      isCurrent: false,
      previousNetWorth: null,
      previousTotals: null,
      upcoming: null,
    });
    expect(september.netWorth.total).toEqual(mxn(9600));
  });

  test('category detail: 6 months, subcategories, vs last month; period entries', async () => {
    const { repos, record } = await setup();
    await repos.categories.saveCategory(
      aCategory({ id: 'cat-tacos', name: 'Tacos', parentId: CATEGORIES.food }),
    );
    await record({ amount: mxn(400), day: localDate('2026-09-10') });
    await record({ amount: mxn(250), day: localDate('2026-10-05') });
    await record({ categoryId: 'cat-tacos', amount: mxn(120), day: localDate('2026-10-06') });
    await record({ amount: mxn(999), day: localDate('2026-10-20') }); // scheduled: never counts

    const view = await repos.ledger.categoryInsight(CATEGORIES.food, TODAY, TODAY).get();
    expect(view).toMatchObject({
      type: 'expense',
      total: mxn(370),
      previousTotal: mxn(400),
      period: { from: '2026-10-01', to: '2026-10-14' },
    });
    expect(view?.months.map((m) => [m.month, m.total.amountMinor])).toEqual([
      ['2026-09-01', 40000],
      ['2026-10-01', 37000],
    ]);
    expect(view?.subcategories.map((r) => [r.categoryId, r.total.amountMinor])).toEqual([
      [CATEGORIES.food, 25000],
      ['cat-tacos', 12000],
    ]);
    expect(await repos.ledger.categoryInsight('nope', TODAY, TODAY).get()).toBeNull();

    const entries = await repos.ledger
      .periodEntries(localDate('2026-10-01'), localDate('2026-10-31'))
      .get();
    expect(entries.map((e) => e.amount.amountMinor)).toEqual([-12000, -25000]);
  });
});
