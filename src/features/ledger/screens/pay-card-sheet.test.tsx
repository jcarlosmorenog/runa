import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { ACCOUNTS, CATEGORIES, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { PayCardSheet } from './pay-card-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => ({ id: 'acc-card' }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function cardServices(): Promise<Services> {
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
  return services;
}

async function show(services: Services) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <PayCardSheet />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return userEvent.setup();
}

test('S7: Pay card starts at the total owed when nothing is due; a full payment clears it', async () => {
  const services = await cardServices();
  await services.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(32480),
    description: '',
    day: services.calendar.today(),
  });
  const user = await show(services);
  expect(await screen.findByText('Pay Oro')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByTestId('pay-amount')).toHaveDisplayValue(/^32480/));
  expect(screen.getByTestId('pay-from')).toHaveTextContent(/BBVA Débito/);

  await user.press(screen.getByTestId('pay-confirm'));
  expect(mockRouter.back).toHaveBeenCalled();
  const balance = async (id: string) => (await services.ledger.account(id).get())!.balance;
  expect(await balance('acc-card')).toEqual(mxn(0));
  expect(await balance(ACCOUNTS.bbva)).toEqual(mxn(-32480));
  // A card payment is a transfer: Net balance only has the purchase.
  expect((await services.ledger.monthToDate(services.calendar.today()).get()).net).toEqual(
    mxn(-32480),
  );
});

test('paying more than owed warns that it stays as a credit', async () => {
  const services = await cardServices();
  const user = await show(services);
  await user.type(await screen.findByTestId('pay-amount'), '120');
  expect(screen.getByTestId('pay-overpay')).toHaveTextContent(
    'MXN 120.00 more than you owe. It stays as a credit on the card.',
  );
});
