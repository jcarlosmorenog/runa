import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useSetupStore } from '../state/setup-store';
import { SetupAccountSheet } from './setup-account-sheet';
import { SetupScreen } from './setup-screen';

const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));

// The native SwiftUI day menu, as a button that picks the next queued day.
const mockDays: number[] = [];
jest.mock('@expo/ui/swift-ui', () => {
  const actual = jest.requireActual('@expo/ui/swift-ui');
  // jest.mock factories can't use imports.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable } = require('react-native');
  return {
    ...actual,
    Host: ({ children }: { children: ReactElement }) => children,
    Picker: ({ onSelectionChange }: { onSelectionChange: (day: number) => void }) => (
      <Pressable testID="day-menu" onPress={() => onSelectionChange(mockDays.shift()!)} />
    ),
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

const freshServices = () => createTestServices({ fresh: true });

const wrap = (services: Services, ui: ReactElement) => (
  <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{ui}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>
  </GestureHandlerRootView>
);

/** Renders `ui`; `swap` replaces it in the same tree (a second render after unmount goes stale). */
async function show(services: Services, ui: ReactElement, params: Record<string, string> = {}) {
  mockParams = params;
  const view = await render(wrap(services, ui));
  const swap = async (next: ReactElement, nextParams: Record<string, string> = {}) => {
    mockParams = nextParams;
    await view.rerender(wrap(services, next));
  };
  return { user: userEvent.setup(), swap };
}

beforeEach(() => {
  jest.clearAllMocks();
  useSetupStore.setState({ progress: null });
});

test('S1: Face ID → currency → categories → an account → All set → Ledger', async () => {
  const services = await freshServices();
  const { user, swap } = await show(services, <SetupScreen />);

  // Step 1: Face ID asks once and turns App lock on (Require after 1 min).
  expect(await screen.findByText('Step 1 of 4')).toBeOnTheScreen();
  expect(await screen.findByText('Lock Runa with Face ID')).toBeOnTheScreen();
  await user.press(screen.getByTestId('setup-face-id-enable'));
  expect(await services.settings.getSetting('appLock')).toEqual({
    enabled: true,
    requireAfter: 60,
  });

  // Step 2: MXN preselected.
  expect(await screen.findByText('Step 2 of 4')).toBeOnTheScreen();
  expect(screen.getByTestId('currency-MXN')).toBeChecked();
  await user.press(screen.getByTestId('setup-continue'));

  // Step 2: uncheck Clothes.
  expect(await screen.findByText('Step 3 of 4')).toBeOnTheScreen();
  expect(screen.getByText('18 of 18 selected')).toBeOnTheScreen();
  await user.press(screen.getByTestId('seed-clothes'));
  expect(screen.getByText('17 of 18 selected')).toBeOnTheScreen();
  await user.press(screen.getByTestId('setup-use-categories'));

  // Step 3: Finish waits for an account.
  expect(await screen.findByText('Add your accounts')).toBeOnTheScreen();
  expect(screen.getByTestId('setup-finish')).toBeDisabled();
  await user.press(screen.getByTestId('setup-add-cash_bank'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/setup/account',
    params: { kind: 'cash_bank' },
  });

  // The Cash & Bank sheet.
  await swap(<SetupAccountSheet key="sheet" />, { kind: 'cash_bank' });
  await user.type(screen.getByTestId('account-name'), 'BBVA Débito');
  await user.type(screen.getByTestId('account-bank'), 'BBVA');
  await user.type(screen.getByTestId('account-balance'), '61480');
  await user.press(screen.getByTestId('account-add'));
  expect(mockRouter.back).toHaveBeenCalled();

  await swap(<SetupScreen key="setup" />);
  expect(await screen.findByTestId('setup-account-BBVA Débito')).toBeOnTheScreen();
  expect(screen.getByText('1 account · you can add more anytime')).toBeOnTheScreen();
  await user.press(screen.getByTestId('setup-finish'));

  // All set, then the Ledger.
  expect(await screen.findByText("You're all set")).toBeOnTheScreen();
  expect(screen.getByTestId('all-set-net-worth')).toHaveTextContent('61,480.00MXN');
  expect(screen.getByLabelText('Face ID, On')).toBeOnTheScreen();
  const [balance] = await services.ledger.accountBalances().get();
  expect(balance?.balance).toEqual(mxn(61480));
  expect(await services.categories.findCategoryByName('Clothes')).toBeNull();

  await user.press(screen.getByTestId('setup-go-to-ledger'));
  expect(await services.settings.getSetting('setupCompletedAt')).not.toBeNull();
});

test('reopens at the saved step; Back goes to the previous one', async () => {
  const services = await freshServices();
  await services.saveSetupProgress({
    step: 'accounts',
    baseCurrency: mxn(0).currency,
    skip: [],
    accounts: [],
  });
  const { user } = await show(services, <SetupScreen />);
  expect(await screen.findByText('Step 4 of 4')).toBeOnTheScreen();
  await user.press(screen.getByTestId('setup-back'));
  expect(await screen.findByText('Step 3 of 4')).toBeOnTheScreen();
});

test('Face ID: Not now goes on with App lock off; a passcode-only iPhone says so', async () => {
  const services = await createTestServices({
    fresh: true,
    deviceAuth: new FakeDeviceAuth('passcode'),
  });
  const { user } = await show(services, <SetupScreen />);
  expect(await screen.findByText('Lock Runa with your passcode')).toBeOnTheScreen();
  expect(screen.getByText('Use device passcode')).toBeOnTheScreen();
  await user.press(screen.getByTestId('setup-face-id-skip'));
  expect(await screen.findByText('Step 2 of 4')).toBeOnTheScreen();
  expect(await services.settings.getSetting('appLock')).toBeNull();
});

test('credit card sheet: name required, then cut and due day', async () => {
  const services = await freshServices();
  await services.saveSetupProgress({
    step: 'accounts',
    baseCurrency: mxn(0).currency,
    skip: [],
    accounts: [],
  });
  const { user } = await show(services, <SetupAccountSheet />, { kind: 'credit_card' });
  await user.press(await screen.findByTestId('account-add'));
  expect(screen.getByTestId('account-name-error')).toHaveTextContent('Enter a name.');
  expect(screen.getByTestId('account-days-error')).toHaveTextContent('Choose the cut and due day.');
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('credit card sheet: saves with the terms', async () => {
  const services = await freshServices();
  await services.saveSetupProgress({
    step: 'accounts',
    baseCurrency: mxn(0).currency,
    skip: [],
    accounts: [],
  });
  const { user } = await show(services, <SetupAccountSheet />, { kind: 'credit_card' });
  await user.type(await screen.findByTestId('account-name'), 'BBVA Oro');
  await user.type(screen.getByTestId('account-last4'), '4471');
  mockDays.push(10, 2);
  const [cut, due] = screen.getAllByTestId('day-menu');
  await user.press(cut!);
  await user.press(due!);
  await user.type(screen.getByTestId('account-balance'), '12480');
  await user.press(screen.getByTestId('account-save'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(useSetupStore.getState().progress?.accounts[0]).toMatchObject({
    name: 'BBVA Oro',
    balance: mxn(12480),
    cardTerms: { statementDay: 10, dueDay: 2, last4: '4471' },
  });
});
