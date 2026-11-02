import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { ConfirmSheet } from './confirm-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn() };
const mockParams = { id: '' };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-14');

/** Rent ×12 from 14 Sep, made that day; today is 14 Oct, so October's is due. */
async function rentDue({ amountVaries = false } = {}) {
  const calendar = new FakeCalendar(localDate('2026-09-14'));
  const services = await createTestServices({ calendar });
  await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(18000),
    },
    description: 'Rent',
    day: localDate('2026-09-14'),
    repeat: {
      recurrence: { frequency: 'monthly' },
      end: { kind: 'after', times: 12 },
      amountVaries,
    },
  });
  calendar.setToday(TODAY);
  const [due] = await services.ledger.dueEntries(TODAY).get();
  mockParams.id = due!.id;
  return services;
}

async function show(services: Services) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <ConfirmSheet />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return userEvent.setup();
}

beforeEach(() => jest.clearAllMocks());

test('Flow 4 B: due today, details, Keep repeating; Confirm posts it', async () => {
  const services = await rentDue();
  const user = await show(services);

  expect(await screen.findByText('Due today · 14 Oct')).toBeOnTheScreen();
  expect(screen.getByText('Rent')).toBeOnTheScreen();
  expect(screen.getByText('Paid from')).toBeOnTheScreen();
  expect(screen.getByTestId('confirm-date')).toHaveTextContent(/14 Oct 2026/);
  expect(screen.getByTestId('confirm-next')).toHaveTextContent(/14 Nov 2026/);
  expect(screen.getByText('Keep repeating monthly')).toBeOnTheScreen();
  expect(screen.getByText('10 of 12 left')).toBeOnTheScreen();
  expect(
    screen.getByText('Confirming adds it to your balances and Net balance.'),
  ).toBeOnTheScreen();

  await user.press(screen.getByText('Confirm expense'));

  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Expense confirmed')).toBeOnTheScreen();
  expect(await services.ledger.dueEntries(TODAY).get()).toEqual([]);
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(-18000));
});

test('Keep repeating off: the series ends after this one', async () => {
  const services = await rentDue();
  const user = await show(services);
  const toggle = await screen.findByTestId('confirm-keep-repeating');
  await act(() => fireEvent(toggle, 'valueChange', false));
  expect(screen.getByText('The series ends after this one.')).toBeOnTheScreen();
  expect(screen.queryByTestId('confirm-next')).toBeNull();

  await user.press(screen.getByTestId('confirm-button'));

  expect(await services.ledger.dayEntries(localDate('2026-11-14')).get()).toEqual([]);
});

test('Skip once: not posted; the toast names the next one', async () => {
  const services = await rentDue();
  const user = await show(services);
  await user.press(await screen.findByTestId('confirm-skip'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Skipped · next on 14 Nov')).toBeOnTheScreen();
  expect(await services.ledger.dayEntries(TODAY).get()).toEqual([]);
});

test('amount changes each time: typed at confirm, last amount as the hint', async () => {
  const services = await rentDue({ amountVaries: true });
  const user = await show(services);
  expect(
    await screen.findByText("Last time MXN 18,000.00 · enter this month's amount"),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('confirm-button')).toBeDisabled();

  await user.type(screen.getByTestId('confirm-amount'), '950');
  await user.press(screen.getByTestId('confirm-button'));

  expect((await services.ledger.monthToDate(TODAY).get()).expenses).toEqual(mxn(950));
});

test('S10: a loan payment shows its number and an editable split; the total follows', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.createLoan({
    id: 'acc-loan',
    openingId: 'open-loan',
    scheduleId: 'sch-loan',
    name: 'Crédito Auto',
    institution: 'BBVA',
    currency: mxn(0).currency,
    owed: mxn(274000),
    annualRate: '0.125',
    vatOnInterest: true,
    paymentsLeft: 36,
    totalPayments: 60,
    nextPaymentOn: TODAY,
    payFromAccountId: ACCOUNTS.bbva,
    color: 'pink',
  });
  const [due] = await services.ledger.dueEntries(TODAY).get();
  mockParams.id = due!.id;
  const user = await show(services);

  expect(await screen.findByTestId('confirm-loan-line')).toHaveTextContent(
    'Payment 25 of 60 · 35 left after this',
  );
  expect(screen.queryByTestId('confirm-keep-repeating')).toBeNull();
  expect(screen.getByTestId('confirm-interest')).toHaveDisplayValue('2854.17');
  await user.clear(screen.getByTestId('confirm-principal'));
  await user.type(screen.getByTestId('confirm-principal'), '5000');
  expect(screen.getByTestId('confirm-amount')).toHaveTextContent(/8,310.84/);

  await user.press(screen.getByText('Confirm payment'));

  expect(await screen.findByText('Payment confirmed')).toBeOnTheScreen();
  expect((await services.ledger.loan('acc-loan').get())?.owed).toEqual(mxn(269000));
  // Interest + VAT are expenses; the principal isn't.
  expect((await services.ledger.monthToDate(TODAY).get()).expenses).toEqual(mxn('3310.84'));
});
