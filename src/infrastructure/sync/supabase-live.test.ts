/**
 * @jest-environment ./jest.live-environment.js
 */
import { type SupabaseClient, createClient } from '@supabase/supabase-js';

import type { DeviceDirectory } from '@/domain/ports';
import { SyncError } from '@/domain/sync';
import { describeDeviceDirectoryContract } from '@/testing/contracts/device-directory-contract';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { mxn, usd } from '@/testing/fixtures';
import {
  SCENARIO_DAY,
  SCENARIO_RATES,
  recordScenarios,
  scenarioSnapshot,
} from '@/testing/scenarios';
import { createTestServices } from '@/testing/test-services';

import { SupabaseDeviceDirectory } from './supabase-device-directory';
import { SupabaseEmailAuth } from './supabase-email-auth';
import { SupabaseSyncTransport } from './supabase-sync-transport';

/**
 * The Supabase adapters against a real project (runa-dev), over the network. Run with
 * `pnpm test:supabase`, which reads the linked project's keys; skipped otherwise. Each run signs
 * in as a new throwaway user (fixtures use fixed ids, which are global on the server) and deletes
 * it at the end, which deletes its rows.
 */
const URL = process.env.RUNA_LIVE_SUPABASE_URL;
const PUBLISHABLE = process.env.RUNA_LIVE_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.RUNA_LIVE_SUPABASE_SECRET_KEY;
const describeLive = URL && PUBLISHABLE && SECRET ? describe : describe.skip;
/** Node's fetch (jest.live-environment.js): Expo's Jest setup stubs the global one. */
const fetch = (globalThis as { __nodeFetch?: typeof globalThis.fetch }).__nodeFetch;
const options = { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } };

const TEST_EMAIL_PREFIX = 'runa-live-test-';

jest.setTimeout(120_000);

describeLive('Supabase (live, runa-dev)', () => {
  let admin: SupabaseClient;
  let userId: string;
  const email = `${TEST_EMAIL_PREFIX}${Date.now()}@example.com`;

  /** A new app client: memory-only session, like a fresh install. */
  const appClient = () => createClient(URL!, PUBLISHABLE!, options);

  /** The 6-digit code the sign-in email would carry, without sending one. */
  async function signInCode() {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error) throw error;
    return data.properties.email_otp;
  }

  async function signedIn() {
    const client = appClient();
    const auth = new SupabaseEmailAuth(client);
    expect(await auth.verifyCode(email, await signInCode())).toBe('ok');
    return {
      auth,
      transport: new SupabaseSyncTransport(client),
      devices: new SupabaseDeviceDirectory(client),
    };
  }

  async function deleteTestUsers() {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const user of data.users.filter((u) => u.email?.startsWith(TEST_EMAIL_PREFIX))) {
      await admin.auth.admin.deleteUser(user.id);
    }
  }

  beforeAll(async () => {
    admin = createClient(URL!, SECRET!, options);
    await deleteTestUsers(); // leftovers from a run that stopped early
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
  });

  afterAll(async () => {
    if (admin) await deleteTestUsers();
  });

  describeDeviceDirectoryContract('SupabaseDeviceDirectory', async () => {
    // Each test starts with no devices (the admin key bypasses RLS).
    await admin.from('devices').delete().eq('owner_id', userId);
    let current: DeviceDirectory = (await signedIn()).devices;
    // `fail` swaps in a client that can't reach any server (connection refused → offline).
    const devices: DeviceDirectory = {
      register: (device) => current.register(device),
      checkIn: (device) => current.checkIn(device),
      list: () => current.list(),
      signOut: (id) => current.signOut(id),
    };
    return {
      devices,
      fail: () => {
        current = new SupabaseDeviceDirectory(
          createClient('http://127.0.0.1:9', PUBLISHABLE!, options),
        );
      },
    };
  });

  test('Flow 1 · sign in: codes are 6 digits; wrong code; unknown emails still read "sent"', async () => {
    const code = await signInCode();
    expect(code).toMatch(/^\d{6}$/);
    const auth = new SupabaseEmailAuth(appClient());
    expect(await auth.verifyCode(email, code === '000000' ? '111111' : '000000')).toBe('invalid');
    // Sign-ups are off; the screen never says who is invited (no email is sent).
    expect(await auth.sendCode(`${TEST_EMAIL_PREFIX}nobody@example.com`)).toBe('sent');
    expect(await auth.verifyCode(email, code)).toBe('ok');
    expect(await auth.user().get()).toMatchObject({ email });
    await auth.signOut();
    expect(await auth.user().get()).toBeNull();
  });

  test('signed out, sync is refused as unauthorized', async () => {
    const transport = new SupabaseSyncTransport(appClient());
    await expect(transport.pull(null, 10)).rejects.toMatchObject({
      constructor: SyncError,
      code: 'unauthorized',
    });
  });

  test('S2–S11 on one iPhone, restored on a new one: same numbers everywhere', async () => {
    const a = await signedIn();
    const phoneA = await createTestServices({
      calendar: new FakeCalendar(SCENARIO_DAY),
      rates: SCENARIO_RATES,
      backend: { kind: 'supabase', ...a },
    });
    await recordScenarios(phoneA);
    const pushStarted = Date.now();
    expect(await phoneA.syncNow()).toMatchObject({ rejected: 0 });
    const pushMs = Date.now() - pushStarted;
    expect(await phoneA.sync.pendingCount().get()).toBe(0);

    const b = await signedIn();
    const phoneB = await createTestServices({
      calendar: new FakeCalendar(SCENARIO_DAY),
      rates: SCENARIO_RATES,
      fresh: true,
      backend: { kind: 'supabase', ...b },
    });
    const restoreStarted = Date.now();
    expect(await phoneB.restoreData()).toEqual({ restored: true });
    const restoreMs = Date.now() - restoreStarted;

    const restored = await scenarioSnapshot(phoneB);
    expect(restored).toEqual(await scenarioSnapshot(phoneA));
    expect(restored.loan).toMatchObject({ owed: mxn('276500.00'), paid: 1 });
    expect(restored.investment).toMatchObject({ value: usd(1980), gain: usd(180) });
    expect(restored.balances.Wise).toEqual(usd(700));
    console.info(`runa-dev: sync push ${pushMs} ms, restore ${restoreMs} ms`);
  });
});
