import { DomainError } from '@/domain/errors';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import {
  ACCOUNTS,
  CATEGORIES,
  INTEREST_EARNED,
  MXN,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  mxn,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { createLending, lendMore, recordRepayment } from './lending';

const TODAY = localDate('2026-10-19');

/** Juan owes 20,000 at 10 % a year, lent from BBVA today (or an old loan). */
async function setup(lentFrom: string | null = ACCOUNTS.bbva) {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of [...SCENARIO_CATEGORIES, INTEREST_EARNED]) await repos.categories.saveCategory(c);
  const deps = { ...repos, calendar: new FakeCalendar(TODAY) };
  await createLending(deps, {
    id: 'acc-juan',
    entryId: 'tx-lent',
    name: 'Préstamo Juan',
    currency: MXN,
    amount: mxn(20000),
    borrower: 'Juan',
    annualRate: '0.1',
    expectedRepaymentOn: localDate('2027-06-30'),
    lentFromAccountId: lentFrom,
    color: 'purple',
  });
  return { repos, deps };
}

const balance = async (repos: Awaited<ReturnType<typeof setup>>['repos'], id: string) =>
  (await repos.ledger.account(id).get())!.balance.amountMinor;
const net = async (repos: Awaited<ReturnType<typeof setup>>['repos']) =>
  (await repos.ledger.monthToDate(TODAY).get()).net;

describe('Money lent (Flow 5 B, G)', () => {
  test('lent from BBVA: BBVA −20,000 · Money lent +20,000; not spending', async () => {
    const { repos } = await setup();
    const view = await repos.ledger.asset('acc-juan').get();
    expect(view?.account.assetTerms?.lending).toEqual({
      borrower: 'Juan',
      annualRate: '0.1',
      expectedRepaymentOn: localDate('2027-06-30'),
    });
    expect(view).toMatchObject({ value: mxn(20000) });
    expect(view?.lending).toEqual({ lent: mxn(20000), repaid: mxn(0), interest: mxn(0) });
    expect(view?.history.map((c) => c.kind)).toEqual(['lending']);
    expect(await balance(repos, ACCOUNTS.bbva)).toBe(-2000000);
    expect(await net(repos)).toEqual(mxn(0));
  });

  test('an old loan opens at what is owed, nothing leaves an account', async () => {
    const { repos } = await setup(null);
    const view = await repos.ledger.asset('acc-juan').get();
    expect(view?.history.map((c) => c.kind)).toEqual(['opening_balance']);
    expect(await balance(repos, ACCOUNTS.bbva)).toBe(0);
  });

  test('repayment 5,200 with 200 interest: owed 15,000, the interest is income', async () => {
    const { repos, deps } = await setup();
    const t = await recordRepayment(deps, {
      id: 'tx-repay',
      accountId: 'acc-juan',
      intoAccountId: ACCOUNTS.bbva,
      amount: mxn(5200),
      interest: mxn(200),
      interestCategoryId: null,
      occurredOn: TODAY,
    });
    expect(t.postings.map((p) => p.amount)).toEqual([mxn(5200), mxn(-5000), mxn(-200)]);
    expect(t.postings[2]?.ref).toEqual({ type: 'category', id: CATEGORIES.interestEarned });
    const view = await repos.ledger.asset('acc-juan').get();
    expect(view).toMatchObject({ value: mxn(15000) });
    expect(view?.lending).toEqual({ lent: mxn(20000), repaid: mxn(5000), interest: mxn(200) });
    expect(await net(repos)).toEqual(mxn(200));
  });

  test('interest alone is an income entry; never more than owed; lend more adds to it', async () => {
    const { repos, deps } = await setup();
    const repayment = {
      id: 'tx-interest',
      accountId: 'acc-juan',
      intoAccountId: ACCOUNTS.bbva,
      amount: mxn(150),
      interest: mxn(150),
      interestCategoryId: null,
      occurredOn: TODAY,
    };
    expect((await recordRepayment(deps, repayment)).kind).toBe('income');
    expect((await repos.ledger.asset('acc-juan').get())?.value).toEqual(mxn(20000));
    await expect(
      recordRepayment(deps, { ...repayment, id: 'x', amount: mxn(20001), interest: mxn(0) }),
    ).rejects.toThrow(DomainError);

    await lendMore(deps, {
      id: 'tx-more',
      accountId: 'acc-juan',
      fromAccountId: ACCOUNTS.cash,
      amount: mxn(5000),
      occurredOn: TODAY,
    });
    expect((await repos.ledger.asset('acc-juan').get())?.lending?.lent).toEqual(mxn(25000));
  });

  test('repaid in full: owed 0, the asset can be archived', async () => {
    const { repos, deps } = await setup();
    await recordRepayment(deps, {
      id: 'tx-repay',
      accountId: 'acc-juan',
      intoAccountId: ACCOUNTS.bbva,
      amount: mxn(20000),
      interest: mxn(0),
      interestCategoryId: null,
      occurredOn: TODAY,
    });
    expect((await repos.ledger.asset('acc-juan').get())?.value).toEqual(mxn(0));
    expect(await balance(repos, ACCOUNTS.bbva)).toBe(0);
  });
});
