import { act, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { DEMO_CODE, DemoEmailAuth, InMemorySyncServer } from '@/testing/sync-devices';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { DevicesScreen } from './devices-screen';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  // The screen loads on focus; in a test it is focused once, when it mounts.
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-11-03');
const EMAIL = 'owner@runa.app';

async function signedInPhone(server: InMemorySyncServer, installId: string) {
  const services = await createTestServices({
    calendar: new FakeCalendar(TODAY),
    backend: { kind: 'demo', transport: server, auth: new DemoEmailAuth(), devices: server },
    installId,
  });
  await services.verifySignIn(EMAIL, DEMO_CODE);
  return services;
}

async function show(services: Services) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>
          <DevicesScreen />
        </ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

test('Flow 9 J: this iPhone is tagged; another one signs out after a confirm', async () => {
  const server = new InMemorySyncServer();
  const a = await signedInPhone(server, 'install-a');
  await signedInPhone(server, 'install-b');
  const alert = jest.spyOn(Alert, 'alert');
  const user = await show(a);
  expect(await screen.findByTestId('device-this')).toHaveTextContent(/This iPhone/);
  expect(screen.getByTestId('device-install-b')).toHaveTextContent(/Not synced yet · Signed in/);
  await user.press(screen.getByTestId('device-install-b'));
  expect(alert.mock.calls[0]?.[0]).toBe('Sign out iPhone?');
  expect(alert.mock.calls[0]?.[1]).toBe(
    "iPhone will be signed out and cleared next time it opens. Changes it hasn't synced will be lost.",
  );
  await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());
  await waitFor(() => expect(screen.queryByTestId('device-install-b')).toBeNull());
  expect(screen.getByText('iPhone signed out')).toBeOnTheScreen();
});

test('offline: says so and offers Try again', async () => {
  const server = new InMemorySyncServer();
  const a = await signedInPhone(server, 'install-a');
  server.failure = 'offline';
  const user = await show(a);
  expect(await screen.findByTestId('devices-problem')).toHaveTextContent(/You're offline/);
  server.failure = null;
  await user.press(screen.getByTestId('devices-retry'));
  expect(await screen.findByTestId('device-this')).toBeOnTheScreen();
});
