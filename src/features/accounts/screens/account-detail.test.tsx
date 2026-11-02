import { act, render, screen, userEvent, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { ActionSheetIOS, Alert, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { useQuickAddRequest } from '@/shared/quick-add-request';
import { ACCOUNTS, CATEGORIES, MXN, mxn } from '@/testing/fixtures';
import { localDate } from '@/domain/time';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { AdjustBalanceSheet } from './adjust-balance-sheet';
import { EditAccountSheet } from './edit-account-sheet';
import { MsiPlanScreen } from './msi-plan-screen';
import { StatementAmountSheet } from './statement-amount-sheet';
import { StatementScreen } from './statement-screen';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
// The native header toolbar is drawn inline so the test can use it.
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  Stack: {
    Screen: () => null,
    Toolbar: Object.assign(({ children }: { children: ReactNode }) => <>{children}</>, {
      Menu: ({ children }: { children: ReactNode }) => <>{children}</>,
      MenuAction: () => null,
    }),
  },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function show(services: Services, ui: ReactElement, params: Record<string, string> = {}) {
  mockParams = params;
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

const DETAIL = <AccountDetailScreen accountId={ACCOUNTS.bbva} activity={<Text>activity</Text>} />;

beforeEach(() => {
  jest.clearAllMocks();
  useQuickAddRequest.setState({ request: null, seq: 0 });
});

test('Flow 5 C: balance, this month, actions open quick add with the account', async () => {
  const services = await createTestServices();
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: '',
    day: services.calendar.today(),
  });
  const user = await show(services, DETAIL);
  expect(await screen.findByTestId('account-balance-value')).toHaveTextContent('−250.00MXN');
  expect(screen.getByText('Out · Oct')).toBeOnTheScreen();
  expect(screen.getByText('activity')).toBeOnTheScreen();

  await user.press(screen.getByTestId('account-transfer'));
  expect(useQuickAddRequest.getState().request).toEqual({
    kind: 'transfer',
    accountId: ACCOUNTS.bbva,
  });
  expect(mockRouter.navigate).toHaveBeenCalledWith('/');
});

test('Flow 5 H: archive at a non-zero balance opens the blocked sheet; at zero it confirms', async () => {
  const services = await createTestServices();
  await services.adjustBalance(ACCOUNTS.bbva, mxn(100));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions');
  sheet.mockImplementation(() => {});
  const user = await show(services, DETAIL);

  const chooseArchive = async () => {
    await user.press(await screen.findByTestId('account-more'));
    const [options, choose] = sheet.mock.calls.at(-1)! as [
      { options: string[] },
      (i: number) => void,
    ];
    await act(() => choose(options.options.indexOf('Archive')));
  };
  await chooseArchive();
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/account/archive',
    params: { id: ACCOUNTS.bbva },
  });

  await act(() => services.adjustBalance(ACCOUNTS.bbva, mxn(0)));
  await chooseArchive();
  const buttons = alert.mock.calls.at(-1)![2]!;
  await act(async () => buttons[1]!.onPress!());
  expect(await services.ledger.archivedAccounts().get()).toHaveLength(1);
});

test('Flow 5 H: Adjust balance previews the difference and records it', async () => {
  const services = await createTestServices();
  const user = await show(services, <AdjustBalanceSheet />, { id: ACCOUNTS.bbva });
  await user.type(await screen.findByTestId('adjust-amount'), '50');
  expect(screen.getByTestId('adjust-preview')).toHaveTextContent(
    "+50.00 will be recorded as Balance Adjustment. It doesn't count in Net balance.",
  );
  await user.press(screen.getByTestId('adjust-confirm'));
  expect((await services.ledger.account(ACCOUNTS.bbva).get())?.balance).toEqual(mxn(50));
  expect(await screen.findByText('Balance adjusted')).toBeOnTheScreen();
});

test('Flow 5 H: Edit has no balance field and locks the currency once used', async () => {
  const services = await createTestServices();
  await services.adjustBalance(ACCOUNTS.bbva, mxn(10));
  const user = await show(services, <EditAccountSheet />, { id: ACCOUNTS.bbva });
  expect(await screen.findByText('Edit BBVA Débito')).toBeOnTheScreen();
  expect(screen.queryByTestId('account-balance')).not.toBeOnTheScreen();
  expect(screen.getByText('Locked: this account already has entries.')).toBeOnTheScreen();
  await user.clear(screen.getByTestId('account-name'));
  await user.type(screen.getByTestId('account-name'), 'BBVA Nómina');
  await user.press(screen.getByTestId('account-add'));
  expect((await services.accounts.getAccount(ACCOUNTS.bbva))?.name).toBe('BBVA Nómina');
  expect(mockRouter.back).toHaveBeenCalled();
});

test('Flow 5 D: a card shows To pay with its due badge, breakdown and statements', async () => {
  const services = await createTestServices();
  await services.createAccount({
    id: 'acc-card',
    openingId: 'open-card',
    kind: 'credit_card',
    name: 'Oro',
    institution: null,
    currency: MXN,
    balance: mxn(0),
    color: 'purple',
    cardTerms: {
      creditLimit: mxn(80000),
      statementDay: 28,
      dueDay: 19,
      last4: '4471',
      statementOverride: null,
      statementOverrideFor: null,
    },
  });
  // Today is 14 Oct: the Sep statement (closed 28 Sep) is due 19 Oct.
  await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(7320),
    description: '',
    day: localDate('2026-09-20'),
  });
  await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(1000),
    description: '',
    day: services.calendar.today(),
  });
  const user = await show(
    services,
    <AccountDetailScreen accountId="acc-card" activity={<Text>activity</Text>} />,
  );
  expect(await screen.findByTestId('card-to-pay-value')).toHaveTextContent('7,320.00');
  expect(screen.getByText('Due in 5d')).toBeOnTheScreen();
  expect(screen.getByTestId('card-available')).toHaveTextContent('71,680.00');
  await user.press(screen.getByTestId('card-breakdown'));
  expect(screen.getByText('Statement charges')).toBeOnTheScreen();
  expect(screen.getByText('Sep 2026')).toBeOnTheScreen();
  expect(screen.getByText('Not paid')).toBeOnTheScreen();

  await user.press(screen.getByTestId('card-pay'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/pay-card',
    params: { id: 'acc-card' },
  });
});

async function cardWithSepStatement() {
  const services = await createTestServices();
  await services.createAccount({
    id: 'acc-card',
    openingId: 'open-card',
    kind: 'credit_card',
    name: 'Oro',
    institution: null,
    currency: MXN,
    balance: mxn(0),
    color: 'purple',
    cardTerms: {
      creditLimit: mxn(80000),
      statementDay: 28,
      dueDay: 19,
      last4: null,
      statementOverride: null,
      statementOverrideFor: null,
    },
  });
  await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(7320),
    description: '',
    day: localDate('2026-09-20'),
  });
  return services;
}

test('Flow 5 D · Edit statement amount: replaces To pay for this statement', async () => {
  const services = await cardWithSepStatement();
  const user = await show(services, <StatementAmountSheet />, { id: 'acc-card' });
  expect(await screen.findByText(/Calculated: 7,320.00/)).toBeOnTheScreen();
  await user.clear(screen.getByTestId('statement-amount'));
  await user.type(screen.getByTestId('statement-amount'), '9320');
  await user.press(screen.getByTestId('statement-save'));
  const status = await services.ledger.cardStatus('acc-card', services.calendar.today()).get();
  expect(status?.toPay).toEqual(mxn(9320));
  expect(status?.statement.overridden).toBe(true);
});

test('Flow 5 D · Statement detail: total, status and summary', async () => {
  const services = await cardWithSepStatement();
  await show(
    services,
    <StatementScreen
      accountId="acc-card"
      closedOn="2026-09-28"
      entries={() => <Text>entries</Text>}
    />,
  );
  expect(await screen.findByTestId('statement-total')).toHaveTextContent('7,320.00');
  expect(screen.getByText('Sep 2026 statement')).toBeOnTheScreen();
  expect(screen.getByText('Closed 28 Sep · due 19 Oct')).toBeOnTheScreen();
  expect(screen.getByText('Not paid')).toBeOnTheScreen();
  expect(screen.getByText('entries')).toBeOnTheScreen();
});

test('Flow 5 D · MSI: the TV bought 12 Jul in 12 MSI is 3 of 12 with 9,000 left', async () => {
  const services = await cardWithSepStatement();
  await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(12000),
    description: 'TV',
    day: localDate('2026-07-12'),
    installments: 12,
  });
  await show(
    services,
    <AccountDetailScreen accountId="acc-card" activity={<Text>activity</Text>} />,
  );
  expect(await screen.findByText('Interest-free installments')).toBeOnTheScreen();
  expect(screen.getByText('3 of 12 · MXN 1,000.00/month')).toBeOnTheScreen();
  expect(screen.getByText('9,000.00')).toBeOnTheScreen();
  // Sep statement: 7,320 charges + one 1,000 installment.
  expect(screen.getByTestId('card-to-pay-value')).toHaveTextContent('8,320.00');
});

test('Flow 5 D · MSI plan detail: each installment with the statement it falls on', async () => {
  const services = await cardWithSepStatement();
  const tv = await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(12000),
    description: 'TV',
    day: localDate('2026-07-12'),
    installments: 12,
  });
  await show(services, <MsiPlanScreen accountId="acc-card" transactionId={tv.id} />);
  expect(await screen.findByTestId('msi-total')).toHaveTextContent('12,000.00');
  expect(screen.getByText('12 · MXN 1,000.00/month')).toBeOnTheScreen();
  expect(screen.getByText('3 of 12')).toBeOnTheScreen();
  expect(screen.getByTestId('msi-left')).toHaveTextContent('9,000.00');
  expect(
    within(screen.getByTestId('installment-1')).getByText('Jul 2026 statement'),
  ).toBeOnTheScreen();
  expect(within(screen.getByTestId('installment-3')).getByText('Billed ✓')).toBeOnTheScreen();
  expect(within(screen.getByTestId('installment-4')).getByText('This cycle')).toBeOnTheScreen();
  expect(within(screen.getByTestId('installment-5')).getByText('Upcoming')).toBeOnTheScreen();
});
