import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  mxn,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { deleteSeries } from './delete-series';
import { type Repeat, extendSeries, recordSeries } from './record-series';

const TODAY = localDate('2026-10-15');
const rent = {
  kind: 'expense' as const,
  accountId: ACCOUNTS.bbva,
  categoryId: CATEGORIES.food,
  amount: mxn(18000),
};

async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const calendar = new FakeCalendar(TODAY);
  const deps = { ...repos, ids: new SequentialIds('id'), calendar };
  const record = (repeat: Repeat, day = TODAY) =>
    recordSeries(deps, { change: rent, description: ' Rent ', day, repeat });
  return { repos, deps, calendar, record };
}

const monthly12: Repeat = {
  recurrence: { frequency: 'monthly' },
  end: { kind: 'after', times: 12 },
  amountVaries: false,
};

describe('recordSeries (Flow 4 D)', () => {
  test('starts today: today’s Rent is added now and the other 11 are scheduled', async () => {
    const { repos, record } = await setup();
    const { posted, scheduled, schedule } = await record(monthly12);
    expect(posted).toMatchObject({
      status: 'cleared',
      occurredOn: '2026-10-15',
      description: 'Rent',
    });
    expect(scheduled).toBe(11);
    expect(schedule.nextIndex).toBeNull();
    const nov = await repos.ledger.dayEntries(localDate('2026-11-15')).get();
    expect(nov).toHaveLength(1);
    expect(nov[0]!.status).toBe('scheduled');
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(-18000));
    expect((await repos.ledger.accountBalances().get())[0]!.balance).toEqual(mxn(-18000));
  });

  test('future start: nothing added today, all scheduled', async () => {
    const { record } = await setup();
    const { posted, scheduled } = await record(monthly12, localDate('2026-10-31'));
    expect(posted).toBeNull();
    expect(scheduled).toBe(12);
  });

  test('open-ended series are created a year ahead and topped up later', async () => {
    const { repos, deps, calendar, record } = await setup();
    const { scheduled, schedule } = await record({
      recurrence: { frequency: 'monthly' },
      end: { kind: 'never' },
      amountVaries: false,
    });
    expect(scheduled).toBe(12); // Nov 2026 … Oct 2027
    expect(schedule.nextIndex).toBe(13);
    expect(await extendSeries(deps)).toBe(0);
    calendar.setToday(localDate('2026-12-20'));
    expect(await extendSeries(deps)).toBe(2); // Nov and Dec 2027
    expect((await repos.schedules.getSchedule(schedule.id))?.nextIndex).toBe(15);
  });

  test('a bad repeat is refused before anything is saved', async () => {
    const { repos, record } = await setup();
    await expect(record({ ...monthly12, end: { kind: 'after', times: 0 } })).rejects.toMatchObject({
      code: 'invalid_repeat',
    });
    expect(await repos.schedules.listSchedules()).toEqual([]);
  });
});

describe('deleteSeries', () => {
  test('Undo removes the series and every occurrence', async () => {
    const { repos, record } = await setup();
    const { schedule } = await record(monthly12);
    await deleteSeries(repos, schedule.id);
    expect(await repos.schedules.getSchedule(schedule.id)).toBeNull();
    expect(await repos.transactions.seriesTransactions(schedule.id)).toEqual([]);
    expect(await repos.transactions.accountTransactions(ACCOUNTS.bbva)).toEqual([]);
  });
});
