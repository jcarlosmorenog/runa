import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { useSyncStatus } from '@/shared/sync-status';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { FakeClipboard } from '@/testing/fakes/fake-clipboard';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { DemoEmailAuth, InMemorySyncServer, StaticConnectivity } from '@/testing/sync-devices';
import { createTestServices } from '@/testing/test-services';
import { AppHeader, ToastProvider } from '@/ui';

import { SyncAgent } from '../components/sync-agent';
import { SettingsScreen } from './settings-screen';
import { SignOutSheet } from './sign-out-sheet';
import { SyncBackupScreen } from './sync-backup-screen';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissAll: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  // Devices (Settings → Account) loads on focus.
  useFocusEffect: () => {},
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-05');
const OWNER = { id: 'u1', email: 'owner@runa.app', createdAt: Date.UTC(2026, 9, 1) };

async function setup({ signedIn = true } = {}) {
  const server = new InMemorySyncServer();
  const auth = new DemoEmailAuth(signedIn ? OWNER : null);
  const connectivity = new StaticConnectivity();
  const clipboard = new FakeClipboard();
  const services = await createTestServices({
    calendar: new FakeCalendar(TODAY),
    backend: { kind: 'demo', transport: server, auth, devices: server },
    connectivity,
    clipboard,
  });
  return { services, server, auth, connectivity, clipboard };
}

async function show(services: Services, ui: ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>
          <SyncAgent />
          {ui}
        </ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

const spend = (services: Services, amount = 250) =>
  services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(amount),
    day: TODAY,
    description: 'Tacos',
  });

beforeEach(() => {
  jest.clearAllMocks();
  useSyncStatus.setState({
    enabled: false,
    online: true,
    running: false,
    waiting: 0,
    problem: null,
    problemAt: null,
    lastSyncedAt: null,
  });
});

test('Flow 2 chip: syncs on its own when signed in; Synced once the outbox is empty', async () => {
  const { services, server } = await setup();
  await show(services, <AppHeader />);
  expect(await screen.findByText('Synced', {}, { timeout: 4000 })).toBeOnTheScreen();
  expect(server.size).toBeGreaterThan(0);
  expect(await services.sync.pendingCount().get()).toBe(0);
});

test('offline: the amber chip counts what waits; back online it syncs', async () => {
  const { services, connectivity } = await setup();
  connectivity.set(false);
  await show(services, <AppHeader />);
  await act(() => spend(services));
  expect(await screen.findByText(/^Offline · \d+ waiting$/)).toBeOnTheScreen();
  await act(async () => connectivity.set(true));
  expect(await screen.findByText('Synced', {}, { timeout: 5000 })).toBeOnTheScreen();
});

test('Flow 9 H: server down is red with Retry and Copy details; nothing is lost', async () => {
  const { services, server, clipboard } = await setup();
  server.failure = 'unavailable';
  const user = await show(services, <SyncBackupScreen waiting={null} />);
  expect(
    await screen.findByText("Runa's server isn't responding", {}, { timeout: 4000 }),
  ).toBeOnTheScreen();
  expect(await services.sync.pendingCount().get()).toBeGreaterThan(0);
  await user.press(screen.getByTestId('sync-copy-details'));
  expect(clipboard.copied[0]).toMatch(/^Runa sync · unavailable · /);
  server.failure = null;
  await user.press(screen.getByTestId('sync-retry'));
  expect(await screen.findByTestId('sync-status-synced')).toBeOnTheScreen();
});

test('Flow 9 H: a refused change is listed; Discard asks first and removes it here', async () => {
  const { services, server } = await setup();
  const accept = server.push.bind(server);
  server.push = async (records) => {
    await accept(records.filter((r) => r.entity !== 'transaction'));
    return {
      rejected: records
        .filter((r) => r.entity === 'transaction')
        .map((r) => ({ entity: r.entity, id: r.id, code: 'unbalanced' })),
    };
  };
  await spend(services);
  const alert = jest.spyOn(Alert, 'alert');
  const user = await show(services, <SyncBackupScreen waiting={null} />);
  expect(
    await screen.findByText("1 change couldn't sync", {}, { timeout: 4000 }),
  ).toBeOnTheScreen();
  expect(screen.getByText(/Expense · Food · 250\.00 · 5 Oct/)).toBeOnTheScreen();
  const [rejection] = (await services.settings.getSetting('syncRejected')) ?? [];
  await user.press(screen.getByTestId(`sync-rejected-discard-${rejection!.id}`));
  expect(alert.mock.calls[0]?.[1]).toBe('This removes it from this iPhone too.');
  await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());
  await waitFor(() => expect(screen.queryByTestId('sync-rejected')).toBeNull());
  expect(await services.ledger.dayEntries(TODAY).get()).toEqual([]);
});

test('Flow 9 L: the session ended → red, "Sign in again"; signing in clears it', async () => {
  const { services, auth } = await setup({ signedIn: false });
  await show(services, <AppHeader />);
  expect(await screen.findByText('Sync error')).toBeOnTheScreen();
  expect(useSyncStatus.getState().problem).toBe('unauthorized');
  await act(async () => {
    await auth.verifyCode(OWNER.email, '123456');
  });
  expect(await screen.findByText('Synced', {}, { timeout: 4000 })).toBeOnTheScreen();
});

test('Flow 9 L: the session ended → Settings still offers Sign out (to switch accounts)', async () => {
  const { services, auth } = await setup({ signedIn: false });
  const user = await show(services, <SettingsScreen />);
  expect(await screen.findByTestId('settings-sync')).toBeOnTheScreen();
  // Never signed in on this iPhone: nothing to sign out of.
  expect(screen.queryByTestId('settings-sign-out')).toBeNull();
  // Signed in once, then the server ended the session (e.g. the user was removed).
  await act(async () => {
    await services.verifySignIn(OWNER.email, '123456');
    await auth.signOut();
  });
  await user.press(await screen.findByTestId('settings-sign-out'));
  expect(mockRouter.push).toHaveBeenCalledWith('/sign-out');
  // Devices needs the server session.
  expect(screen.queryByTestId('settings-devices')).toBeNull();
});

test('Flow 9 K without a session: Sign out says what will be lost and offers no sync', async () => {
  // E.g. reached from Sign in again on an iPhone that saved no email: nothing ever synced.
  const { services } = await setup({ signedIn: false });
  await spend(services);
  const user = await show(services, <SignOutSheet />);
  expect(await screen.findByText(/changes haven't synced yet\./)).toBeOnTheScreen();
  expect(screen.getByText(/changes will be lost\./)).toBeOnTheScreen();
  expect(screen.queryByTestId('sign-out-sync')).toBeNull();
  await user.press(screen.getByTestId('sign-out-confirm'));
  await waitFor(async () => expect(await services.ledger.accountBalances().get()).toEqual([]));
});

test('Flow 9 K: with waiting changes, Sign out anyway clears this iPhone', async () => {
  const { services, connectivity } = await setup();
  connectivity.set(false);
  await spend(services);
  const user = await show(services, <SignOutSheet />);
  expect(await screen.findByText(/changes haven't synced yet\./)).toBeOnTheScreen();
  expect(screen.getByTestId('sign-out-sync')).toBeDisabled();
  await user.press(screen.getByTestId('sign-out-confirm'));
  await waitFor(async () => expect(await services.ledger.accountBalances().get()).toEqual([]));
  expect(await services.auth!.user().get()).toBeNull();
});
