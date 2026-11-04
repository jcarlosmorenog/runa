import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { useHideAmounts } from '@/shared/hide-amounts';
import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { AmountText, AppHeader, HiddenAmountsBanner, ToastProvider } from '@/ui';

import { HideAmountsSync } from '../components/hide-amounts-sync';
import { SettingsScreen } from './settings-screen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: () => {} }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

let listeners: ((state: AppStateStatus) => void)[] = [];
beforeEach(() => {
  listeners = [];
  useHideAmounts.setState({ hidden: false, revealed: false });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener);
    return { remove: () => (listeners = listeners.filter((l) => l !== listener)) };
  });
});
afterEach(() => jest.restoreAllMocks());

async function show(services: Services, ui: ReactElement) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <HideAmountsSync />
            {ui}
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
}

const amount = <AmountText value={mxn(250)} testID="amount" />;

test('Flow 9 E: the Settings switch hides every amount; off asks Face ID', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await createTestServices({ deviceAuth });
  await show(
    services,
    <>
      <SettingsScreen />
      {amount}
    </>,
  );
  expect(screen.getByTestId('amount')).toHaveTextContent(/250\.00/);
  fireEvent(await screen.findByTestId('settings-hide-amounts'), 'valueChange', true);
  await waitFor(() => expect(screen.getByTestId('amount')).toHaveTextContent('•••••'));
  expect(screen.getByLabelText('Amount hidden')).toBeOnTheScreen();
  fireEvent(screen.getByTestId('settings-hide-amounts'), 'valueChange', false);
  await waitFor(() => expect(screen.getByTestId('amount')).toHaveTextContent(/250\.00/));
  expect(deviceAuth.prompts).toBe(1);
});

test('tap a hidden amount: Face ID shows amounts until Runa goes to the background', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await createTestServices({ deviceAuth });
  await services.hideAmounts();
  await show(services, amount);
  await waitFor(() => expect(screen.getByTestId('amount')).toHaveTextContent('•••••'));
  fireEvent.press(screen.getByTestId('amount'));
  await waitFor(() => expect(screen.getByTestId('amount')).toHaveTextContent(/250\.00/));
  expect(deviceAuth.prompts).toBe(1);
  await act(async () => listeners.forEach((listener) => listener('background')));
  expect(screen.getByTestId('amount')).toHaveTextContent('•••••');
});

test('long press on ᚠ hides amounts with a toast; again asks Face ID to show them', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await createTestServices({ deviceAuth });
  await show(
    services,
    <>
      <AppHeader />
      {amount}
    </>,
  );
  fireEvent(screen.getByTestId('app-header-brand'), 'longPress');
  expect(await screen.findByText('Amounts hidden')).toBeOnTheScreen();
  expect(await services.settings.getSetting('hideAmounts')).toBe(true);
  expect(screen.getByTestId('amount')).toHaveTextContent('•••••');
  fireEvent(screen.getByTestId('app-header-brand'), 'longPress');
  expect(await screen.findByText('Amounts shown')).toBeOnTheScreen();
  expect(deviceAuth.prompts).toBe(1);
});

test('the banner says what is going on: Show asks Face ID, Hide hides again', async () => {
  const deviceAuth = new FakeDeviceAuth();
  const services = await createTestServices({ deviceAuth });
  await services.hideAmounts();
  await show(
    services,
    <>
      <AppHeader />
      <HiddenAmountsBanner />
      {amount}
    </>,
  );
  expect(
    await screen.findByText('Amounts hidden. Tap a figure or use Face ID to show.'),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('home-mark-hidden')).toBeOnTheScreen();
  fireEvent.press(screen.getByText('Show'));
  expect(
    await screen.findByText('Amounts shown until Runa goes to the background.'),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('amount')).toHaveTextContent(/250\.00/);
  fireEvent.press(screen.getByText('Hide'));
  await waitFor(() => expect(screen.getByTestId('amount')).toHaveTextContent('•••••'));
});
