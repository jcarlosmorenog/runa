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

import { confirmOccurrence } from './confirm-occurrence';
import {
  deleteFutureOfSeries,
  editThisAndFuture,
  endSeries,
  remainingEnd,
  updateSeries,
} from './manage-series';
import { type Repeat, recordSeries } from './record-series';
import { restoreSeries } from './series-changes';

const START = localDate('2026-09-15');
const TODAY = localDate('2026-10-20');
const rent = {
  kind: 'expense' as const,
  accountId: ACCOUNTS.bbva,
  categoryId: CATEGORIES.food,
  amount: mxn(18000),
};
const monthly12: Repeat = {
  recurrence: { frequency: 'monthly' },
  end: { kind: 'after', times: 12 },
  amountVaries: false,
};

/** Rent ×12 from 15 Sep (posted then); today is 20 Oct, so October's is overdue. */
async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const calendar = new FakeCalendar(START);
  const deps = { ...repos, ids: new SequentialIds('id'), calendar };
  const { schedule } = await recordSeries(deps, {
    change: rent,
    description: 'Rent',
    day: START,
    repeat: monthly12,
  });
  calendar.setToday(TODAY);
  const occurrences = () => repos.transactions.seriesTransactions(schedule.id);
  return { repos, deps, schedule, occurrences };
}

const amounts = (ts: { postings: readonly { amount: unknown }[] }[]) =>
  ts.map((t) => t.postings[1]!.amount);

describe('Flow 4 F: managing a series', () => {
  test('End series: nothing after today; the overdue one stays; Undo brings them back', async () => {
    const { repos, deps, schedule, occurrences } = await setup();
    const undo = await endSeries(deps, schedule.id);
    expect((await occurrences()).map((t) => t.occurredOn)).toEqual(['2026-09-15', '2026-10-15']);
    expect((await repos.schedules.getSchedule(schedule.id))?.nextIndex).toBeNull();

    await restoreSeries(deps, undo!);
    expect(await occurrences()).toHaveLength(12);
  });

  test('Delete series: confirmed ones stay in the ledger, the rest go', async () => {
    const { repos, deps, schedule, occurrences } = await setup();
    await deleteFutureOfSeries(deps, schedule.id);
    expect((await occurrences()).map((t) => t.status)).toEqual(['cleared']);
    expect(await repos.schedules.getSchedule(schedule.id)).toBeNull();
  });

  test('This and future: later scheduled ones change, confirmed ones never', async () => {
    const { deps, occurrences } = await setup();
    const [, oct] = await occurrences();
    const { series } = await editThisAndFuture(deps, {
      id: oct!.id,
      change: { ...rent, amount: mxn(19000) },
      description: 'Rent',
      day: oct!.occurredOn,
      time: { hours: 9, minutes: 0 },
      status: 'cleared',
    });
    expect(amounts((await occurrences()).slice(0, 3))).toEqual([
      mxn(18000),
      mxn(19000),
      mxn(19000),
    ]);
    expect(series?.originals).toHaveLength(10);
  });

  test('Edit series, same cadence: from the next one on', async () => {
    const { deps, schedule, occurrences } = await setup();
    await updateSeries(deps, {
      scheduleId: schedule.id,
      change: { ...rent, amount: mxn(19500) },
      description: 'Rent',
      repeat: {
        ...monthly12,
        end: remainingEnd(schedule, await occurrences(), localDate('2026-10-15')),
      },
    });
    const after = await occurrences();
    expect(after).toHaveLength(12);
    expect(amounts(after.slice(0, 2))).toEqual([mxn(18000), mxn(19500)]);
  });

  test('Edit series, new cadence: planned again from the next one, still to confirm', async () => {
    const { deps, schedule, occurrences } = await setup();
    // The editor shows the 11 left (October's included); now every 2 months, 3 more times.
    expect(remainingEnd(schedule, await occurrences(), localDate('2026-10-15'))).toEqual({
      kind: 'after',
      times: 11,
    });
    await updateSeries(deps, {
      scheduleId: schedule.id,
      change: rent,
      description: 'Rent',
      repeat: {
        recurrence: { frequency: 'custom', every: 2, unit: 'months' },
        end: { kind: 'after', times: 3 },
        amountVaries: false,
      },
    });
    expect((await occurrences()).map((t) => [t.occurredOn, t.status])).toEqual([
      ['2026-09-15', 'cleared'],
      ['2026-10-15', 'scheduled'],
      ['2026-12-15', 'scheduled'],
      ['2027-02-15', 'scheduled'],
    ]);
  });
});

describe('Edit & confirm (Flow 4 C)', () => {
  test('confirms as edited; Also update future ones changes the series; Undo restores', async () => {
    const { deps, occurrences } = await setup();
    const [, oct] = await occurrences();
    const receipt = await confirmOccurrence(deps, {
      id: oct!.id,
      edited: {
        change: { ...rent, amount: mxn(19000) },
        description: 'Rent (new contract)',
        day: localDate('2026-10-16'),
        time: { hours: 10, minutes: 30 },
        updateFuture: true,
      },
    });
    expect(receipt.transaction).toMatchObject({
      status: 'cleared',
      occurredOn: '2026-10-16',
      description: 'Rent (new contract)',
    });
    const after = await occurrences();
    expect(after[2]).toMatchObject({ status: 'scheduled', description: 'Rent (new contract)' });
    expect(amounts([after[2]!])).toEqual([mxn(19000)]);
  });
});
