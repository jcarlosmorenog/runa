import { fireEvent, render, screen, userEvent, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { ACCOUNTS, CATEGORIES, mxn, usd } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountsScreen } from './accounts-screen';
import { NewAccountSheet } from './new-account-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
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

beforeEach(() => jest.clearAllMocks());

test('Flow 5 A: net worth, groups with subtotals, USD in MXN at the cached rate', async () => {
  const services = await createTestServices({
    rates: [{ date: '2026-10-13', base: 'USD', quote: 'MXN', rate: '18.55' }],
  });
  await services.recordEntry({
    kind: 'income',
    accountId: ACCOUNTS.wiseUsd,
    categoryId: CATEGORIES.salary,
    amount: usd(2000),
    description: '',
    day: services.calendar.today(),
  });
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: '',
    day: services.calendar.today(),
  });
  await show(services, <AccountsScreen />);

  expect(await screen.findByTestId('net-worth-value')).toHaveTextContent('36,850.00MXN');
  const cash = screen.getByTestId('group-cash_bank');
  expect(within(cash).getByText('Cash & Bank')).toBeOnTheScreen();
  expect(within(cash).getByText('36,850.00')).toBeOnTheScreen();
  expect(within(cash).getByText('≈ MXN 37,100.00')).toBeOnTheScreen();
  expect(screen.getByTestId('group-credit_cards')).toBeOnTheScreen();
});

test('Flow 5 B: New account → Cash & Bank → added; a taken name is refused', async () => {
  const services = await createTestServices();
  const user = await show(services, <NewAccountSheet />);
  await user.press(screen.getByTestId('new-cash_bank'));
  await user.type(screen.getByTestId('account-name'), 'efectivo');
  await user.press(screen.getByTestId('account-add'));
  expect(await screen.findByTestId('account-name-error')).toHaveTextContent(
    'You already have an open account called efectivo.',
  );

  await user.clear(screen.getByTestId('account-name'));
  await user.type(screen.getByTestId('account-name'), 'Banorte');
  await user.type(screen.getByTestId('account-balance'), '8500');
  await user.press(screen.getByTestId('account-add'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Account added')).toBeOnTheScreen();
  const banorte = (await services.ledger.accountBalances().get()).find(
    (b) => b.account.name === 'Banorte',
  );
  expect(banorte?.balance).toEqual(mxn(8500));
});

test('Flow 5 A: VoiceOver Move up reorders within the group (drag is the same use case)', async () => {
  const services = await createTestServices();
  await show(services, <AccountsScreen />);
  await fireEvent(await screen.findByTestId('account-row-Wise'), 'accessibilityAction', {
    nativeEvent: { actionName: 'moveUp' },
  });
  const names = (await services.accounts.listAccounts())
    .filter((a) => a.type !== 'credit_card')
    .map((a) => a.name);
  expect(names).toEqual(['BBVA Débito', 'Wise', 'Efectivo']);
});
