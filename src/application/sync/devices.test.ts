import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { DEMO_CODE, DemoEmailAuth, InMemorySyncServer } from '@/testing/sync-devices';
import { createTestServices } from '@/testing/test-services';

const EMAIL = 'owner@runa.app';

/** An iPhone signed in to the shared server with its own install id. */
async function signedInPhone(server: InMemorySyncServer, installId: string) {
  const auth = new DemoEmailAuth();
  const services = await createTestServices({
    backend: { kind: 'demo', transport: server, auth, devices: server },
    installId,
  });
  await services.sendSignInCode(EMAIL);
  expect(await services.verifySignIn(EMAIL, DEMO_CODE)).toBe('ok');
  return { services, auth };
}

describe('Flow 9 J · Devices', () => {
  test('both iPhones are listed after signing in; each knows which one it is', async () => {
    const server = new InMemorySyncServer();
    const a = await signedInPhone(server, 'install-a');
    await signedInPhone(server, 'install-b');
    await a.services.syncNow();
    const list = await a.services.listDevices();
    expect(list?.thisId).toBe('install-a');
    expect(list?.devices.map((d) => d.id)).toEqual(['install-a', 'install-b']);
    expect(list?.devices[0]).toMatchObject({ name: 'iPhone', lastSyncedAt: expect.any(Number) });
  });

  test('signed out from another iPhone: cleared at its next sync, before pushing anything', async () => {
    const server = new InMemorySyncServer();
    const a = await signedInPhone(server, 'install-a');
    const b = await signedInPhone(server, 'install-b');
    await a.services.signOutDevice('install-b');
    await b.services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
      description: 'Not synced',
      day: b.services.calendar.today(),
    });
    expect(await b.services.syncNow()).toBeNull();
    expect(await b.auth.user().get()).toBeNull();
    expect(await b.services.ledger.accountBalances().get()).toEqual([]);
    expect(server.size).toBe(0);
    expect((await a.services.listDevices())?.devices.map((d) => d.id)).toEqual(['install-a']);
    // Signing in again on it lists it again.
    await b.services.verifySignIn(EMAIL, DEMO_CODE);
    expect((await a.services.listDevices())?.devices.map((d) => d.id).sort()).toEqual([
      'install-a',
      'install-b',
    ]);
  });

  test('Sign out on this iPhone takes it off the list', async () => {
    const server = new InMemorySyncServer();
    const a = await signedInPhone(server, 'install-a');
    const b = await signedInPhone(server, 'install-b');
    await b.services.signOut();
    expect((await a.services.listDevices())?.devices.map((d) => d.id)).toEqual(['install-a']);
  });

  test('without a backend there is no list', async () => {
    const services = await createTestServices();
    expect(await services.listDevices()).toBeNull();
  });
});
