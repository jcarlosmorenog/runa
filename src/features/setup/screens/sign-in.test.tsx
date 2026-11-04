import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { DemoEmailAuth, InMemorySyncServer, StaticConnectivity } from '@/testing/sync-devices';
import { createTestServices } from '@/testing/test-services';
import { localDate } from '@/domain/time';
import { ToastProvider } from '@/ui';

import { CodeScreen } from './code-screen';
import { RestoringScreen } from './restoring-screen';
import { SignInScreen } from './sign-in-screen';

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function show(services: Services, ui: ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{ui}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

async function fresh(server = new InMemorySyncServer(), auth = new DemoEmailAuth()) {
  const connectivity = new StaticConnectivity();
  const services = await createTestServices({
    fresh: true,
    backend: { kind: 'demo', transport: server, auth, devices: server },
    connectivity,
  });
  return { services, auth, connectivity, server };
}

test('Flow 1 · 1: Send code waits for a valid email, then always moves on', async () => {
  const { services, auth } = await fresh();
  const onSent = jest.fn();
  const user = await show(services, <SignInScreen onSent={onSent} />);
  expect(screen.getByTestId('sign-in-send')).toBeDisabled();
  await user.type(screen.getByTestId('sign-in-email'), 'Owner@Runa.app');
  await user.press(screen.getByTestId('sign-in-send'));
  await waitFor(() => expect(onSent).toHaveBeenCalledWith('owner@runa.app'));
  expect(auth.sent).toEqual(['owner@runa.app']);
});

test('Flow 1 · 1: offline and rate-limited say so', async () => {
  const { services, auth, connectivity } = await fresh();
  connectivity.set(false);
  const user = await show(services, <SignInScreen onSent={jest.fn()} />);
  expect(await screen.findByText("You're offline. Connect to sign in.")).toBeOnTheScreen();
  connectivity.set(true);
  auth.failure = 'rate_limited';
  await user.type(screen.getByTestId('sign-in-email'), 'owner@runa.app');
  await user.press(screen.getByTestId('sign-in-send'));
  expect(await screen.findByText(/Too many attempts\. Try again in \d:\d\d\./)).toBeOnTheScreen();
  expect(screen.getByTestId('sign-in-send')).toBeDisabled();
});

test('Flow 1 · 2: a wrong code clears with a message; the right one verifies', async () => {
  const { services } = await fresh();
  const onVerified = jest.fn();
  const user = await show(
    services,
    <CodeScreen email="owner@runa.app" onVerified={onVerified} onChangeEmail={jest.fn()} />,
  );
  await user.type(screen.getByTestId('sign-in-code-input'), '111111');
  expect(
    await screen.findByText("That code isn't valid. Check it or request a new one."),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('sign-in-code-input')).toHaveDisplayValue('');
  expect(await services.settings.getSetting('restorePending')).toBeNull();
  await user.type(screen.getByTestId('sign-in-code-input'), '123456');
  await waitFor(() => expect(onVerified).toHaveBeenCalled());
  expect(await services.settings.getSetting('signedInEmail')).toBe('owner@runa.app');
  expect(await services.settings.getSetting('restorePending')).toBe(true);
});

test('Flow 1 · 3: a new iPhone restores the data and skips setup', async () => {
  const server = new InMemorySyncServer();
  const first = await createTestServices({
    backend: { kind: 'demo', transport: server, auth: new DemoEmailAuth(), devices: server },
  });
  await first.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    day: localDate('2026-10-05'),
    description: 'Tacos',
  });
  await first.syncNow();

  const { services } = await fresh(server);
  await services.verifySignIn('owner@runa.app', '123456');
  await show(services, <RestoringScreen />);
  await waitFor(async () =>
    expect(await services.settings.getSetting('setupCompletedAt')).not.toBeNull(),
  );
  expect(await services.settings.getSetting('restorePending')).toBeNull();
  expect((await services.ledger.accountBalances().get()).length).toBeGreaterThan(0);
});
