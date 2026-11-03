import { buildTransaction } from '@/domain/ledger';
import { localDate } from '@/domain/time';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aTransaction,
  mxn,
} from '@/testing/fixtures';
import { InMemorySyncServer, syncDevice } from '@/testing/sync-devices';

import { discardRejected, syncNow } from './sync-now';

function device(server: InMemorySyncServer, name: string) {
  const phone = syncDevice(server, name);
  return { ...phone, sync: () => syncNow(phone.deps) };
}

async function seed(repos: ReturnType<typeof device>['repos']) {
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
}

const expense = (id: string, amount: number) =>
  aTransaction(
    buildTransaction('expense', {
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(amount),
    }),
    { id, occurredOn: localDate('2026-10-14') },
  );

const balance = async (repos: ReturnType<typeof device>['repos']) =>
  (await repos.ledger.accountBalances().get()).find((b) => b.account.id === ACCOUNTS.bbva)?.balance;

describe('Sync (Architecture · Sync)', () => {
  test('a new iPhone restores everything; edits travel both ways', async () => {
    const server = new InMemorySyncServer();
    const a = device(server, 'a');
    await seed(a.repos);
    await a.repos.transactions.saveTransaction(expense('t1', 250));
    expect(await a.repos.sync.pendingCount().get()).toBe(
      SCENARIO_ACCOUNTS.length + SCENARIO_CATEGORIES.length + 1,
    );
    const first = await a.sync();
    expect(first.pushed).toBe(SCENARIO_ACCOUNTS.length + SCENARIO_CATEGORIES.length + 1);
    expect(await a.repos.sync.pendingCount().get()).toBe(0);

    const b = device(server, 'b');
    await b.sync();
    expect(await balance(b.repos)).toEqual(mxn(-250));
    expect(await b.repos.sync.pendingCount().get()).toBe(0); // pulled, not queued again
    const [entry] = await b.repos.ledger.dayEntries(localDate('2026-10-14')).get();
    expect(entry).toMatchObject({ id: 't1', category: { name: 'Food' } });

    b.clock.advance(60_000);
    await b.repos.transactions.saveTransaction(expense('t2', 100));
    await b.repos.transactions.deleteTransaction('t1');
    await b.sync();
    await a.sync();
    expect(await balance(a.repos)).toEqual(mxn(-100));
  });

  test('last write wins: the newer edit stays on both', async () => {
    const server = new InMemorySyncServer();
    const a = device(server, 'a');
    await seed(a.repos);
    await a.repos.transactions.saveTransaction(expense('t1', 250));
    await a.sync();
    const b = device(server, 'b');
    await b.sync();

    a.clock.advance(1_000);
    await a.repos.transactions.saveTransaction(expense('t1', 300));
    b.clock.advance(5_000);
    await b.repos.transactions.saveTransaction(expense('t1', 999));
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await balance(a.repos)).toEqual(mxn(-999));
    expect(await balance(b.repos)).toEqual(mxn(-999));
  });

  test('a refused change stays waiting and is listed; Discard removes it here', async () => {
    const server = new InMemorySyncServer();
    const refuse = server.push.bind(server);
    server.push = async (records) => {
      const result = await refuse(records.filter((r) => r.id !== 't1'));
      return {
        rejected: [
          ...result.rejected,
          ...records
            .filter((r) => r.id === 't1')
            .map((r) => ({ entity: r.entity, id: r.id, code: 'unbalanced' })),
        ],
      };
    };
    const a = device(server, 'a');
    await seed(a.repos);
    await a.repos.transactions.saveTransaction(expense('t1', 250));
    expect(await a.sync()).toMatchObject({ rejected: 1 });
    expect(await a.repos.sync.pendingCount().get()).toBe(1);
    expect(await a.repos.settings.getSetting('syncRejected')).toEqual([
      { entity: 'transaction', id: 't1', code: 'unbalanced', at: expect.any(Number) },
    ]);
    expect((await a.repos.ledger.unsyncedEntries().get()).map((e) => e.id)).toEqual(['t1']);

    await discardRejected(a.deps, { entity: 'transaction', id: 't1' });
    expect(await a.repos.sync.pendingCount().get()).toBe(0);
    expect(await balance(a.repos)).toEqual(mxn(0));
    expect(await a.repos.settings.getSetting('syncRejected')).toBeNull();
  });

  test('offline: nothing is marked synced; Sign out erases this iPhone', async () => {
    const server = new InMemorySyncServer();
    const a = device(server, 'a');
    await seed(a.repos);
    server.failure = 'offline';
    await expect(a.sync()).rejects.toMatchObject({ code: 'offline' });
    expect(await a.repos.sync.pendingCount().get()).toBeGreaterThan(0);
    await a.repos.sync.eraseAll();
    expect(await a.repos.ledger.accountBalances().get()).toEqual([]);
    expect(await a.repos.sync.pendingCount().get()).toBe(0);
  });
});
