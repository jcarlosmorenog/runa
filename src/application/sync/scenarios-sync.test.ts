import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { mxn, usd } from '@/testing/fixtures';
import {
  SCENARIO_DAY,
  SCENARIO_RATES,
  recordScenarios,
  scenarioSnapshot,
} from '@/testing/scenarios';
import { DEMO_CODE, DemoEmailAuth, InMemorySyncServer } from '@/testing/sync-devices';
import { createTestServices } from '@/testing/test-services';

const OWNER = { id: 'u1', email: 'owner@runa.app', createdAt: Date.UTC(2026, 9, 1) };

/** One iPhone signed in to the shared server; `fresh` = a new install (Flow 1 · Sign in). */
async function phone(server: InMemorySyncServer, fresh: boolean) {
  return createTestServices({
    calendar: new FakeCalendar(SCENARIO_DAY),
    rates: SCENARIO_RATES,
    fresh,
    backend: {
      kind: 'demo',
      transport: server,
      auth: new DemoEmailAuth(fresh ? null : OWNER),
      devices: server,
    },
  });
}

describe('Scenarios after a sync (Scenario test pass S1–S11)', () => {
  test('a new iPhone restores S2–S11 and reads the same numbers everywhere', async () => {
    const server = new InMemorySyncServer();
    const a = await phone(server, false);
    await recordScenarios(a);
    await a.syncNow();
    expect(await a.sync.pendingCount().get()).toBe(0);

    const b = await phone(server, true);
    await b.sendSignInCode(OWNER.email);
    await b.verifySignIn(OWNER.email, DEMO_CODE);
    expect(await b.restoreData()).toEqual({ restored: true });

    const restored = await scenarioSnapshot(b);
    expect(restored).toEqual(await scenarioSnapshot(a));
    // Golden numbers on the restored phone.
    expect(restored.loan).toMatchObject({ owed: mxn('276500.00'), paid: 1 });
    expect(restored.investment).toMatchObject({ value: usd(1980), gain: usd(180) });
    // Wise USD: −1,800 (S5) − 500 (S9) + 3,000 (S8).
    expect(restored.balances.Wise).toEqual(usd(700));
    // Income 3,000 USD × 18.55; expenses: food, TV, ATM fee, loan interest + VAT (R8).
    expect(restored.month).toMatchObject({
      income: mxn(55650),
      expenses: mxn(250 + 12000 + 35 + 3625),
    });
  });
});
