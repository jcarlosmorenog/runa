import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Appearance, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { ThemeSync } from '../components/theme-sync';
import { SettingsScreen } from './settings-screen';
import { ThemeScreen } from './theme-screen';

const mockRouter = { push: jest.fn(), navigate: jest.fn() };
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
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{ui}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

afterEach(() => jest.restoreAllMocks());

test('Flow 9 G: Dark applies to the whole app at once; System goes back to the iPhone', async () => {
  const setScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const services = await createTestServices();
  const user = await show(
    services,
    <>
      <ThemeSync />
      <ThemeScreen />
    </>,
  );
  expect(await screen.findByTestId('theme-system')).toBeChecked();
  await user.press(screen.getByTestId('theme-dark'));
  await waitFor(() => expect(setScheme).toHaveBeenLastCalledWith('dark'));
  expect(await services.settings.getSetting('theme')).toBe('dark');
  await user.press(screen.getByTestId('theme-system'));
  await waitFor(() => expect(setScheme).toHaveBeenLastCalledWith('auto'));
});

test('Settings home: General · Privacy & security · Data · Appearance; Language opens iOS Settings', async () => {
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const services = await createTestServices();
  await services.setTheme('dark');
  const user = await show(services, <SettingsScreen />);
  expect(await screen.findByTestId('settings-base-currency')).toHaveTextContent(/MXN/);
  expect(screen.getByTestId('settings-theme')).toHaveTextContent(/Dark/);
  expect(screen.getByTestId('settings-language')).toHaveTextContent(/English/);
  await user.press(screen.getByTestId('settings-language'));
  expect(openSettings).toHaveBeenCalled();
  await user.press(screen.getByTestId('settings-accounts'));
  expect(mockRouter.navigate).toHaveBeenCalledWith('/accounts');
});
