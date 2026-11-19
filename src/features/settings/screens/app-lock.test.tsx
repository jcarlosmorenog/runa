import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AppLockGate } from '../components/app-lock-gate';
import { AppLockScreen } from './app-lock-screen';
import { SettingsScreen } from './settings-screen';

const mockRouter = { back: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  // Devices (Settings → Account) loads on focus; these tests aren't signed in.
  useFocusEffect: () => {},
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function show(services: Services, ui: ReactElement) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>{ui}</ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return userEvent.setup();
}

/** Captures the AppState listeners so tests can send the app away and back. */
let listeners: ((state: AppStateStatus) => void)[] = [];
const sendAppState = (state: AppStateStatus) =>
  act(async () => listeners.forEach((listener) => listener(state)));
beforeEach(() => {
  jest.clearAllMocks();
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener);
    return { remove: () => (listeners = listeners.filter((l) => l !== listener)) };
  });
});
afterEach(() => jest.restoreAllMocks());

async function withLock(deviceAuth = new FakeDeviceAuth(), requireAfter: 0 | 300 = 0) {
  const services = await createTestServices({ deviceAuth });
  const answer = deviceAuth.next;
  deviceAuth.next = 'success';
  await services.enableAppLock({ message: '', fallback: '', cancel: '' });
  await services.setRequireAfter(requireAfter);
  deviceAuth.next = answer;
  deviceAuth.prompts = 0;
  return services;
}

/** Launch: locked, Face ID asked once, then open (once its answer has landed). */
async function unlockedAtLaunch(deviceAuth: FakeDeviceAuth) {
  await waitFor(() => expect(deviceAuth.prompts).toBe(1));
  await waitFor(() => expect(screen.queryByTestId('app-lock')).toBeNull());
}

test('Flow 9 D: App lock on asks Face ID once; Require after; the Settings row follows', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await createTestServices({ deviceAuth });
  const user = await show(services, <AppLockScreen />);
  expect(
    await screen.findByText(
      'Runa asks for Face ID when you open it. The app switcher never shows your amounts.',
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByTestId('app-lock-after-0')).toBeNull();
  fireEvent(screen.getByTestId('app-lock-switch'), 'valueChange', true);
  await waitFor(() => expect(deviceAuth.prompts).toBe(1));
  expect(await screen.findByTestId('app-lock-after-60')).toBeSelected();
  await user.press(screen.getByTestId('app-lock-after-300'));
  expect(await services.settings.getSetting('appLock')).toEqual({
    enabled: true,
    requireAfter: 300,
  });
});

test('the Settings home shows App lock with its method and delay', async () => {
  const services = await withLock(undefined, 300);
  await show(services, <SettingsScreen />);
  expect(await screen.findByTestId('settings-app-lock')).toHaveTextContent(/Face ID · 5 min/);
});

test('Face ID off for Runa in iOS: the toggle stays off and points to iOS Settings', async () => {
  const services = await createTestServices({
    deviceAuth: new FakeDeviceAuth('face_id', 'unavailable'),
  });
  await show(services, <AppLockScreen />);
  fireEvent(await screen.findByTestId('app-lock-switch'), 'valueChange', true);
  expect(await screen.findByText('Face ID is off for Runa in iOS Settings.')).toBeOnTheScreen();
  expect(screen.getByTestId('app-lock-open-settings')).toBeOnTheScreen();
  expect(await services.settings.getSetting('appLock')).toBeNull();
});

test('launch: locked with the Face ID prompt; success opens Runa', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await withLock(deviceAuth);
  await show(services, <AppLockGate />);
  await unlockedAtLaunch(deviceAuth);
});

test('not recognized: Try again re-runs Face ID', async () => {
  const deviceAuth = new FakeDeviceAuth('face_id', 'failed');
  const services = await withLock(deviceAuth);
  const user = await show(services, <AppLockGate />);
  expect(await screen.findByText('Runa is locked')).toBeOnTheScreen();
  expect(screen.getByText("Face ID didn't recognize you")).toBeOnTheScreen();
  deviceAuth.next = 'success';
  await user.press(screen.getByTestId('app-lock-retry'));
  expect(deviceAuth.prompts).toBe(2);
  expect(screen.queryByTestId('app-lock')).toBeNull();
});

test('app switcher: covered while away; Immediately locks again on return', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await withLock(deviceAuth);
  const user = await show(services, <AppLockGate />);
  await unlockedAtLaunch(deviceAuth);
  await sendAppState('inactive');
  expect(screen.getByText('Content hidden')).toBeOnTheScreen();
  await sendAppState('background');
  deviceAuth.next = 'cancelled';
  await sendAppState('active');
  expect(await screen.findByText('Runa is locked')).toBeOnTheScreen();
  expect(screen.getByTestId('app-lock-retry')).toBeOnTheScreen();
  deviceAuth.next = 'success';
  await user.press(screen.getByTestId('app-lock-passcode'));
  expect(screen.queryByTestId('app-lock')).toBeNull();
});

test('Require after 5 min: a short trip away only covers', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await withLock(deviceAuth, 300);
  await show(services, <AppLockGate />);
  await unlockedAtLaunch(deviceAuth);
  await sendAppState('background');
  await sendAppState('active');
  expect(screen.queryByTestId('app-lock')).toBeNull();
  expect(deviceAuth.prompts).toBe(1);
});
