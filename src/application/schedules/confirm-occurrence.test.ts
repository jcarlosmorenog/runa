import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  mxn,
  usd,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { confirmOccurrence, skipOccurrence, undoOccurrence } from './confirm-occurrence';
import { type Repeat, recordSeries } from './record-series';

const START = localDate('2026-09-15');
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

/** Rent from 15 Sep ×12, created on 15 Sep; the app is then opened on `today`. */
async function setup(today = localDate('2026-10-15')) {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const calendar = new FakeCalendar(START);
  const ids = new SequentialIds('id');
  const { schedule } = await recordSeries(
    { ...repos, ids, calendar },
    { change: rent, description: 'Rent', day: START, repeat: monthly12 },
  );
  calendar.setToday(today);
  const deps = { ...repos, ids, calendar };
  const series = async () => (await repos.transactions.seriesTransactions(schedule.id)).slice(1);
  return { repos, deps, schedule, series };
}

describe('confirmOccurrence (Flow 4 B)', () => {
  test('Confirm on the due day: counts in balances and the Net balance on its day', async () => {
    const { repos, deps, series } = await setup();
    const oct = (await series())[0]!;
    expect((await repos.ledger.dueEntries(localDate('2026-10-15')).get()).map((e) => e.id)).toEqual(
      [oct.id],
    );

    const { transaction, next } = await confirmOccurrence(deps, { id: oct.id });

    expect(transaction).toMatchObject({ status: 'cleared', occurredOn: '2026-10-15' });
    expect(next).toBe('2026-11-15');
    expect((await repos.ledger.monthToDate(localDate('2026-10-15')).get()).net).toEqual(
      mxn(-18000),
    );
    expect(await repos.ledger.dueEntries(localDate('2026-10-15')).get()).toEqual([]);
  });

  test('overdue keeps its date; early confirm saves today', async () => {
    const { deps, series } = await setup(localDate('2026-11-20'));
    const [oct, nov, dec] = await series();
    expect((await confirmOccurrence(deps, { id: oct!.id })).transaction.occurredOn).toBe(
      '2026-10-15',
    );
    expect((await confirmOccurrence(deps, { id: nov!.id })).transaction.occurredOn).toBe(
      '2026-11-15',
    );
    expect((await confirmOccurrence(deps, { id: dec!.id })).transaction.occurredOn).toBe(
      '2026-11-20',
    );
  });

  test('a typed amount replaces the scheduled one', async () => {
    const { deps, series } = await setup();
    const oct = (await series())[0]!;
    const { transaction } = await confirmOccurrence(deps, { id: oct.id, amount: mxn(18500) });
    expect(transaction.postings.map((p) => p.amount)).toEqual([mxn(-18500), mxn(18500)]);
  });

  test('Keep repeating off ends the series after this one; Undo brings it all back', async () => {
    const { repos, deps, schedule, series } = await setup();
    const oct = (await series())[0]!;

    const receipt = await confirmOccurrence(deps, { id: oct.id, endSeries: true });

    expect(receipt.series?.removedIds).toHaveLength(10);
    expect(await series()).toHaveLength(1);
    expect((await repos.schedules.getSchedule(schedule.id))?.nextIndex).toBeNull();

    await undoOccurrence(deps, receipt);
    const back = await series();
    expect(back).toHaveLength(11);
    expect(back[0]).toMatchObject({ id: oct.id, status: 'scheduled' });
  });

  test('only scheduled entries can be confirmed', async () => {
    const { deps, series } = await setup();
    const oct = (await series())[0]!;
    await confirmOccurrence(deps, { id: oct.id });
    await expect(confirmOccurrence(deps, { id: oct.id })).rejects.toMatchObject({
      code: 'not_scheduled',
    });
  });

  test('an exchange is recorded with the amount received typed now', async () => {
    const { repos, deps } = await setup();
    const ids = new SequentialIds('fx');
    const { schedule } = await recordSeries(
      { ...repos, ids, calendar: deps.calendar },
      {
        change: {
          kind: 'transfer',
          fromAccountId: ACCOUNTS.wiseUsd,
          toAccountId: ACCOUNTS.bbva,
          amount: usd(100),
          received: mxn(1800),
        },
        description: '',
        day: localDate('2026-10-16'),
        repeat: monthly12,
      },
    );
    const first = (await repos.transactions.seriesTransactions(schedule.id))[0]!;
    const { transaction } = await confirmOccurrence(deps, { id: first.id, received: mxn(1850) });
    expect(transaction).toMatchObject({ kind: 'exchange', occurredOn: '2026-10-15' });
    expect(transaction.fxRate?.rate).toBe('18.5');
  });
});

describe('skipOccurrence', () => {
  test('never posted, uses up the occurrence, and Undo puts it back', async () => {
    const { repos, deps, series } = await setup();
    const oct = (await series())[0]!;

    const receipt = await skipOccurrence(deps, oct.id);

    expect(receipt.transaction.status).toBe('void');
    expect(receipt.next).toBe('2026-11-15');
    expect(await repos.ledger.dueEntries(localDate('2026-10-15')).get()).toEqual([]);
    expect(await repos.ledger.dayEntries(localDate('2026-10-15')).get()).toEqual([]);
    expect((await repos.ledger.monthToDate(localDate('2026-10-15')).get()).net).toEqual(mxn(0));

    await undoOccurrence(deps, receipt);
    expect((await series())[0]!.status).toBe('scheduled');
  });
});
