import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  MXN,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  USD,
  mxn,
  usd,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { recordEntry } from '../ledger';
import { addManualRate, deleteManualRate } from './manual-rates';

const TODAY = localDate('2026-10-14');

async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar(TODAY) };
  // S8: a 3,500 USD salary into Wise USD today.
  await recordEntry(deps, {
    kind: 'income',
    accountId: ACCOUNTS.wiseUsd,
    categoryId: CATEGORIES.salary,
    amount: usd(3500),
    description: '',
    day: TODAY,
  });
  return { repos, deps };
}

describe('Manual rates (Flow 9 C, S8)', () => {
  test('S8: with no rate the salary is left out and Net balance is approximate', async () => {
    const { repos } = await setup();
    expect(await repos.ledger.monthToDate(TODAY).get()).toMatchObject({
      income: mxn(0),
      approximate: true,
    });
  });

  test('S8: a manual 18.40 for today converts it exactly: +64,400.00; delete brings ≈ back', async () => {
    const { repos, deps } = await setup();
    await repos.rates.saveRate({
      date: TODAY,
      base: USD,
      quote: MXN,
      rate: '18.55',
      source: 'banxico',
    });
    await addManualRate(deps, { date: TODAY, base: USD, quote: MXN, rate: '18.40' });
    expect(await repos.ledger.monthToDate(TODAY).get()).toMatchObject({
      income: mxn(64400),
      net: mxn(64400),
      approximate: false,
    });

    // Banxico's applies again once the manual one goes.
    await deleteManualRate(deps, { date: TODAY, base: USD, quote: MXN });
    expect((await repos.ledger.monthToDate(TODAY).get()).income).toEqual(mxn(64925));
    expect(await repos.ledger.rates().get()).toHaveLength(1);
  });

  test('a manual rate must be positive and for today or earlier', async () => {
    const { deps } = await setup();
    await expect(
      addManualRate(deps, { date: localDate('2026-10-15'), base: USD, quote: MXN, rate: '18.4' }),
    ).rejects.toMatchObject({ code: 'invalid_date' });
    await expect(
      addManualRate(deps, { date: TODAY, base: USD, quote: MXN, rate: '0' }),
    ).rejects.toMatchObject({ code: 'invalid_rate' });
  });
});
