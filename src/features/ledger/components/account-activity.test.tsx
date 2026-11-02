import { render, screen, userEvent } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountActivity } from './account-activity';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function show(services: Services) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <AccountActivity accountId={ACCOUNTS.bbva} />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return userEvent.setup();
}

test('Flow 5 C: Upcoming on top, days below; search and the In / Out filter', async () => {
  const services = await createTestServices();
  const today = services.calendar.today();
  const entry = (description: string, kind: 'expense' | 'income', day = today) =>
    services.recordEntry({
      kind,
      accountId: ACCOUNTS.bbva,
      categoryId: kind === 'income' ? CATEGORIES.salary : CATEGORIES.food,
      amount: mxn(100),
      description,
      day,
    });
  await entry('Oxxo', 'expense');
  await entry('Salary', 'income');
  await entry('Oxxo groceries', 'expense', localDate('2026-10-01'));
  await entry('Rent', 'expense', localDate('2026-10-20'));
  await services.recordTransfer({
    fromAccountId: ACCOUNTS.cash,
    toAccountId: ACCOUNTS.bbva,
    amount: mxn(50),
    description: 'Deposit',
    day: today,
  });
  const user = await show(services);

  expect(await screen.findByText('Upcoming')).toBeOnTheScreen();
  expect(screen.getByText('1 scheduled')).toBeOnTheScreen();
  expect(screen.getByText('Today')).toBeOnTheScreen();
  expect(screen.getByText('3 entries')).toBeOnTheScreen();

  await user.type(screen.getByTestId('account-search'), 'oxxo');
  expect(screen.getByText('Oxxo')).toBeOnTheScreen();
  expect(screen.getByText('Oxxo groceries')).toBeOnTheScreen();
  expect(screen.queryByText('Salary')).not.toBeOnTheScreen();

  await user.clear(screen.getByTestId('account-search'));
  await user.press(screen.getByRole('tab', { name: 'In' }));
  expect(screen.getByText('Salary')).toBeOnTheScreen();
  expect(screen.getByText('Deposit')).toBeOnTheScreen();
  expect(screen.queryByText('Oxxo')).not.toBeOnTheScreen();
});

test('Flow 6 H: a purchase shows this account’s side (−400,000.00 from BBVA), not a neutral price', async () => {
  const services = await createTestServices();
  const today = services.calendar.today();
  await services.recordAssetPurchase({
    assetId: 'acc-car',
    purchaseId: 'tx-car',
    name: 'Mazda CX-5',
    kind: 'vehicle',
    currency: mxn(0).currency,
    price: mxn(400000),
    purchasedOn: today,
    icon: 'car-front',
    color: 'gray',
    downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(400000) },
    fees: [],
    loan: null,
  });
  await show(services);
  expect(
    await screen.findByLabelText(/Asset purchase, BBVA Débito to Mazda CX-5, [−-]400,000.00/),
  ).toBeOnTheScreen();
});
