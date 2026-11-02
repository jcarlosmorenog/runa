import { render, screen, userEvent, within } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { mxn } from '@/testing/fixtures';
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
// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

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

test('Flow 5 B · Loan: the preview follows the form; Add plans the payments', async () => {
  // Today 14 Oct: the next payment defaults to 14 Nov.
  const services = await createTestServices({
    calendar: new FakeCalendar(localDate('2026-10-14')),
  });
  const user = await show(services, <NewAccountSheet />);

  await user.press(screen.getByTestId('new-loan'));
  await user.type(screen.getByTestId('loan-name'), 'Crédito Auto');
  await user.type(screen.getByTestId('loan-owed'), '300000');
  await user.type(screen.getByTestId('loan-rate'), '12.5');
  await user.type(screen.getByTestId('loan-left'), '60');

  const preview = await screen.findByTestId('loan-preview');
  expect(preview).toHaveTextContent(/Monthly payment ≈ MXN 7,058.48 · last on 14 Oct 2031/);
  expect(preview).toHaveTextContent(/14 Nov · principal 3,433.48 · interest 3,125.00 · VAT 500.00/);
  expect(screen.getByTestId('loan-pay-from')).toHaveTextContent(/BBVA Débito/);

  await user.press(screen.getByTestId('loan-add'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Account added')).toBeOnTheScreen();

  const loan = (await services.accounts.listAccounts()).find((a) => a.type === 'loan')!;
  const view = await services.ledger.loan(loan.id).get();
  expect(view).toMatchObject({ owed: mxn(300000), left: 60, paid: 0 });
  expect(view?.next?.split?.interest).toEqual(mxn('3125.00'));
});

test('the Accounts row reads 36 of 60 left · next date; the form checks what it needs', async () => {
  const services = await createTestServices({
    calendar: new FakeCalendar(localDate('2026-10-14')),
  });
  await services.createLoan({
    id: 'acc-loan',
    openingId: 'open-loan',
    scheduleId: 'sch-loan',
    name: 'Crédito Auto',
    institution: 'BBVA',
    currency: mxn(0).currency,
    owed: mxn(200000),
    annualRate: '0.125',
    vatOnInterest: true,
    paymentsLeft: 36,
    totalPayments: 60,
    nextPaymentOn: localDate('2026-11-15'),
    payFromAccountId: 'acc-bbva-mxn',
    color: 'pink',
  });
  await show(services, <AccountsScreen />);
  const row = await screen.findByTestId('account-row-Crédito Auto');
  expect(row).toHaveTextContent(/36 of 60 left · next 15 Nov/);
  expect(within(row).getByText('OWED')).toBeOnTheScreen();
});

test('Add without the required fields shows what is missing', async () => {
  const services = await createTestServices();
  const user = await show(services, <NewAccountSheet />);
  await user.press(screen.getByTestId('new-loan'));
  await user.type(screen.getByTestId('loan-name'), 'Hipoteca');
  await user.type(screen.getByTestId('loan-total'), '10');
  await user.type(screen.getByTestId('loan-left'), '20');
  await user.press(screen.getByTestId('loan-add'));
  expect(screen.getByText('Enter what is left to pay.')).toBeOnTheScreen();
  expect(screen.getByText('Enter the yearly rate, 0 to 100 %.')).toBeOnTheScreen();
  expect(
    screen.getByText('Total payments can’t be less than the payments left.'),
  ).toBeOnTheScreen();
  expect(mockRouter.back).not.toHaveBeenCalled();
});
