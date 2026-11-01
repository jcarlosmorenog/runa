import { render, screen, within } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { ACCOUNTS, CATEGORIES, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { StatementEntries } from './statement-entries';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

test('Flow 5 D · Statement detail: payments after the cut, charges in the period', async () => {
  const services = await createTestServices();
  await services.createAccount({
    id: 'acc-oro',
    openingId: 'open-oro',
    kind: 'credit_card',
    name: 'Oro',
    institution: null,
    currency: MXN,
    balance: mxn(0),
    color: 'purple',
    cardTerms: {
      creditLimit: null,
      statementDay: 28,
      dueDay: 19,
      last4: null,
      statementOverride: null,
      statementOverrideFor: null,
    },
  });
  const spend = (description: string, day: string) =>
    services.recordEntry({
      kind: 'expense',
      accountId: 'acc-oro',
      categoryId: CATEGORIES.food,
      amount: mxn(100),
      description,
      day: localDate(day),
    });
  await spend('Gasolina', '2026-09-10');
  await spend('After the cut', '2026-10-02');
  await services.recordTransfer({
    fromAccountId: ACCOUNTS.bbva,
    toAccountId: 'acc-oro',
    amount: mxn(100),
    description: 'Card payment',
    day: localDate('2026-10-05'),
  });
  const status = await services.ledger.cardStatus('acc-oro', services.calendar.today()).get();

  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 430, height: 932 },
          insets: { top: 54, left: 0, right: 0, bottom: 34 },
        }}
      >
        <ServicesProvider services={services}>
          <ToastProvider>
            <StatementEntries accountId="acc-oro" statement={status!.statement} />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  const payments = await screen.findByTestId('statement-payments');
  const charges = screen.getByTestId('statement-charges');
  expect(within(payments).getByText('Card payment')).toBeOnTheScreen();
  expect(within(charges).getByText('Gasolina')).toBeOnTheScreen();
  expect(within(charges).queryByText('After the cut')).not.toBeOnTheScreen();
});
