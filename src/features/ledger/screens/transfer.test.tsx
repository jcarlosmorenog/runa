import { act, render, screen, userEvent } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { ACCOUNTS, MXN, mxn } from '@/testing/fixtures';
import { TEST_CARD, createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useLedgerStore } from '../state/ledger-store';
import { LedgerScreen } from './ledger-screen';

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const initialStore = useLedgerStore.getState();

async function openTransferTab(services: Services) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <LedgerScreen />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  const user = userEvent.setup();
  await user.press(await screen.findByRole('tab', { name: 'Transfer' }));
  return user;
}

/** What the account sheet does when a row is tapped. */
const pick = (side: 'from' | 'to', id: string) =>
  act(() => {
    const store = useLedgerStore.getState();
    (side === 'to' ? store.setToAccountId : store.setAccountId)(id);
  });

beforeEach(() => useLedgerStore.setState(initialStore, true));

describe('Ledger · Transfer tab (Flow 3)', () => {
  test('S6: cash withdrawal with ATM fee; only the fee touches Net balance', async () => {
    const user = await openTransferTab(await createTestServices());
    expect(await screen.findByRole('button', { name: 'To, Choose' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Add transfer' })).toBeDisabled();

    await pick('to', ACCOUNTS.cash);
    await user.type(screen.getByLabelText('Amount'), '2000');
    await user.press(screen.getByRole('button', { name: 'Add fee' }));
    await user.type(screen.getByLabelText('Fee'), '30');
    expect(screen.getByText('BBVA Débito − 2,030.00 (2,000.00 + 30.00 fee)')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Label, Transfer' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Add transfer' }));
    expect(
      await screen.findByLabelText(
        'Transfer, BBVA Débito to Efectivo, 2,000.00 Mexican pesos, fee 30.00 Mexican pesos',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('+ 30.00 fee')).toBeOnTheScreen();
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('−30.00MXN');
    // Type and accounts stay; the fee closes (Flow 2 B).
    expect(screen.getByRole('button', { name: 'Add fee' })).toBeOnTheScreen();
  });

  test('S7: To a credit card becomes Pay card, labelled Card payment', async () => {
    const user = await openTransferTab(await createTestServices());
    await pick('to', TEST_CARD);
    expect(await screen.findByRole('button', { name: 'Label, Card payment' })).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Amount'), '1200');
    await user.press(screen.getByRole('button', { name: 'Pay card' }));
    expect(await screen.findByText('Card payment added')).toBeOnTheScreen();
  });

  test('S9: USD → MXN exchange from the Banxico estimate to the typed amount', async () => {
    const user = await openTransferTab(
      await createTestServices({
        rates: [{ date: '2026-10-14', base: 'USD', quote: 'MXN', rate: '18.55' }],
      }),
    );
    await pick('from', ACCOUNTS.wiseUsd);
    await pick('to', ACCOUNTS.bbva);

    await user.type(await screen.findByLabelText('You send'), '1000');
    expect(screen.getByLabelText('You receive, 18,550.00')).toBeOnTheScreen();
    expect(screen.getByText('Estimated · enter what your bank gave you')).toBeOnTheScreen();
    expect(screen.getByText('Banxico today 18.55')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('You receive, 18,550.00'), '18420');
    expect(screen.getByText('1 USD = 18.42 MXN')).toBeOnTheScreen();
    expect(screen.queryByTestId('rate-warning')).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Record exchange' }));
    expect(await screen.findByText('Wise → BBVA Débito · 1,000.00 USD @ 18.42')).toBeOnTheScreen();
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('0.00MXN');
  });

  test('a rate far from Banxico warns but still records', async () => {
    const user = await openTransferTab(
      await createTestServices({
        rates: [{ date: '2026-10-13', base: 'USD', quote: 'MXN', rate: '18.55' }],
      }),
    );
    await pick('from', ACCOUNTS.wiseUsd);
    await pick('to', ACCOUNTS.bbva);
    expect(await screen.findByText('Banxico 13 Oct 18.55')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('You send'), '1000');
    await user.type(screen.getByLabelText('You receive, 18,550.00'), '17200');
    expect(screen.getByTestId('rate-warning')).toHaveTextContent(
      'Your rate is 7 % off Banxico. Check both amounts.',
    );
    expect(screen.getByRole('button', { name: 'Record exchange' })).toBeEnabled();
  });

  test('offline with no cached rate: no estimate, You receive must be typed', async () => {
    const user = await openTransferTab(await createTestServices());
    await pick('from', ACCOUNTS.wiseUsd);
    await pick('to', ACCOUNTS.bbva);
    expect(await screen.findByText('Banxico rate unavailable offline')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('You send'), '1000');
    expect(screen.getByRole('button', { name: 'Record exchange' })).toBeDisabled();
  });
});

test('Flow 3 B inline: To a card shows the amount chips; Total balance fills the amount', async () => {
  const services = await createTestServices();
  await services.createAccount({
    id: 'acc-oro',
    openingId: 'open-oro',
    kind: 'credit_card',
    name: 'Oro',
    institution: null,
    currency: MXN,
    balance: mxn(1500),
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
  const user = await openTransferTab(services);
  await pick('to', 'acc-oro');
  expect(await screen.findByTestId('card-payment-chips')).toBeOnTheScreen();
  await user.press(screen.getByTestId('pay-chip-total'));
  expect(screen.getByLabelText('Amount')).toHaveDisplayValue('1500.00');
});
