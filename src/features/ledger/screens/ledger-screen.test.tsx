import { act, fireEvent, render, screen, userEvent, within } from '@testing-library/react-native';
import { ActionSheetIOS } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useLedgerStore } from '../state/ledger-store';
import { LedgerScreen } from './ledger-screen';

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const FOOD = { id: CATEGORIES.food, name: 'Food', icon: 'utensils', color: 'orange' };
const initialStore = useLedgerStore.getState();

async function renderLedger(services: Services) {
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
}

/** What the category sheet does when a row is tapped. */
const chooseFood = () => act(() => useLedgerStore.getState().setCategory(FOOD));

beforeEach(() => useLedgerStore.setState(initialStore, true));

describe('Ledger · quick add (Flow 2 B, S2)', () => {
  test('first use: empty list and a zero Net balance', async () => {
    await renderLedger(await createTestServices());
    expect(await screen.findByTestId('first-use')).toBeOnTheScreen();
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('0.00MXN');
    expect(screen.getByRole('button', { name: 'Add expense' })).toBeDisabled();
  });

  test('adding an expense shows the row, updates Net balance, and Undo removes it', async () => {
    const user = userEvent.setup();
    await renderLedger(await createTestServices());

    // The first account is preselected; the category comes back from the picker sheet.
    expect(await screen.findByRole('button', { name: 'Paid from, BBVA Débito' })).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Amount'), '250');
    await chooseFood();
    await user.type(screen.getByPlaceholderText('Description (optional)'), 'Tacos El Güero');
    await user.press(await screen.findByRole('button', { name: 'Add expense' }));

    const row = await screen.findByLabelText(
      'Expense, Tacos El Güero, Food, BBVA Débito, -250.00 Mexican pesos',
    );
    expect(within(row).getByText('BBVA Débito → Food')).toBeOnTheScreen();
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('−250.00MXN');
    expect(screen.getByText('1 entry')).toBeOnTheScreen();

    // The form keeps type and account, clears the rest (Flow 2 B).
    expect(screen.getByLabelText('Amount')).toHaveDisplayValue('');
    expect(screen.getByRole('button', { name: 'Category, Choose' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByTestId('first-use')).toBeOnTheScreen();
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('0.00MXN');
  });

  test('a future day schedules instead of adding (R4)', async () => {
    const user = userEvent.setup();
    await renderLedger(
      await createTestServices({ calendar: new FakeCalendar(localDate('2026-10-14')) }),
    );

    await user.press(await screen.findByRole('button', { name: 'Next day' }));
    expect(screen.getByText('Will be scheduled for 15 Oct.')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Amount'), '589');
    await chooseFood();
    await user.press(await screen.findByRole('button', { name: 'Schedule expense' }));

    expect(await screen.findByText('Scheduled')).toBeOnTheScreen();
    // Scheduled entries stay out of Net balance until confirmed.
    expect(screen.getByTestId('net-balance-value')).toHaveTextContent('0.00MXN');

    await user.press(screen.getByRole('button', { name: 'Back to today' }));
    expect(screen.getByTestId('ledger-day')).toHaveTextContent('14 Oct 2026');
  });

  test('switching to Income clears an expense category', async () => {
    const user = userEvent.setup();
    await renderLedger(await createTestServices());
    await chooseFood();

    await user.press(await screen.findByRole('tab', { name: 'Income' }));
    expect(screen.getByRole('button', { name: 'Category, Choose' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Received in, BBVA Débito' })).toBeOnTheScreen();
  });

  test('Delete (VoiceOver action or swipe) removes at once; Undo restores it', async () => {
    const user = userEvent.setup();
    await renderLedger(await createTestServices());
    await user.type(await screen.findByLabelText('Amount'), '120');
    await chooseFood();
    await user.press(await screen.findByRole('button', { name: 'Add expense' }));
    const row = await screen.findByTestId('entry-1');

    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    expect(await screen.findByText('Entry deleted')).toBeOnTheScreen();
    expect(screen.queryByTestId('entry-1')).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByTestId('entry-1')).toBeOnTheScreen();
  });
});

test('S3: a card expense in 12 MSI counts in full this month and shows MSI 0/12', async () => {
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
      creditLimit: mxn(80000),
      statementDay: 28,
      dueDay: 19,
      last4: null,
      statementOverride: null,
      statementOverrideFor: null,
    },
  });
  await renderLedger(services);
  const user = userEvent.setup();
  await act(() => {
    const store = useLedgerStore.getState();
    store.setAccountId('acc-oro');
    store.setCategory(FOOD);
  });
  await user.type(await screen.findByLabelText('Amount'), '12000');
  // A Switch toggles through its value-change event.
  await fireEvent(screen.getByTestId('installments-toggle'), 'valueChange', true);
  expect(screen.getByTestId('installments-preview')).toHaveTextContent(
    '12 × MXN 1,000.00 · first on the Oct statement',
  );
  expect(screen.getByText('Counts as MXN 12,000.00 spent this month.')).toBeOnTheScreen();
  // Repeat and MSI don't mix (Flow 4 D).
  expect(screen.getByRole('button', { name: 'Repeat · Not with installments' })).toBeDisabled();
  await user.press(screen.getByTestId('installments-6'));
  expect(screen.getByTestId('installments-preview')).toHaveTextContent(/^6 × MXN 2,000.00/);

  await user.press(screen.getByRole('button', { name: 'Add expense' }));
  expect(await screen.findByText('MSI 0/6')).toBeOnTheScreen();
  expect(screen.getByTestId('net-balance-value')).toHaveTextContent('−12,000.00MXN');
  const status = await services.ledger.cardStatus('acc-oro', services.calendar.today()).get();
  expect(status?.plans[0]).toMatchObject({ months: 6, monthly: mxn(2000), billed: 0 });
});

test('Flow 4 D: a monthly Rent, 12 times: today’s is added, 11 scheduled; Undo removes the series', async () => {
  const services = await createTestServices();
  await renderLedger(services);
  const user = userEvent.setup();
  expect(await screen.findByRole('button', { name: 'Repeat · Never' })).toBeOnTheScreen();
  await user.type(screen.getByLabelText('Amount'), '18000');
  await chooseFood();
  await user.type(screen.getByPlaceholderText('Description (optional)'), 'Rent');
  // What Done on the Repeat sheet does.
  await act(() =>
    useLedgerStore.getState().setRepeat({
      recurrence: { frequency: 'monthly' },
      end: { kind: 'after', times: 12 },
      amountVaries: false,
    }),
  );
  expect(
    screen.getByRole('button', { name: 'Repeat · Monthly on the 14th · 12 times' }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Adds today's now · schedules 11 more")).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Add expense' }));
  expect(await screen.findByText('Rent added · 11 scheduled')).toBeOnTheScreen();
  expect(
    await screen.findByLabelText(
      'Expense, Rent, Food, BBVA Débito, -18,000.00 Mexican pesos, repeats monthly',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('net-balance-value')).toHaveTextContent('−18,000.00MXN');
  // The form forgets the repeat after adding.
  expect(screen.getByRole('button', { name: 'Repeat · Never' })).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByTestId('first-use')).toBeOnTheScreen();
});

test('Flow 4 A, E: the To confirm banner turns red when overdue; rows read Due and Overdue', async () => {
  const calendar = new FakeCalendar(localDate('2026-09-07'));
  const services = await createTestServices({ calendar });
  await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(500),
    },
    description: 'Cleaning',
    day: localDate('2026-09-07'),
    repeat: { recurrence: { frequency: 'weekly' }, end: { kind: 'never' }, amountVaries: false },
  });
  calendar.setToday(localDate('2026-09-21'));
  await renderLedger(services);

  expect(await screen.findByTestId('to-confirm-banner')).toHaveTextContent(
    /2 due · 1 overdue.*Review/,
  );
  expect(screen.getByText('1 entry · 1 scheduled')).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      'Expense, Cleaning, Food, BBVA Débito, -500.00 Mexican pesos, due, repeats weekly',
    ),
  ).toBeOnTheScreen();

  await act(() => useLedgerStore.getState().selectDay(localDate('2026-09-14')));
  expect(
    await screen.findByLabelText(
      'Expense, Cleaning, Food, BBVA Débito, -500.00 Mexican pesos, overdue, repeats weekly',
    ),
  ).toBeOnTheScreen();

  const [overdue] = await services.ledger.dueEntries(localDate('2026-09-21')).get();
  await act(() => services.confirmOccurrence({ id: overdue!.id }));
  expect(await screen.findByTestId('to-confirm-banner')).toHaveTextContent(/1 scheduled entry due/);
});

test('Flow 4 E: Delete on a scheduled series row offers Skip this one · Delete this and future', async () => {
  const sheet = jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => {});
  const calendar = new FakeCalendar(localDate('2026-09-21'));
  const services = await createTestServices({ calendar });
  await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(500),
    },
    description: 'Cleaning',
    day: localDate('2026-09-14'),
    repeat: {
      recurrence: { frequency: 'weekly' },
      end: { kind: 'after', times: 4 },
      amountVaries: false,
    },
  });
  await renderLedger(services);
  await act(() => useLedgerStore.getState().selectDay(localDate('2026-09-28')));
  const row = await screen.findByLabelText(/Cleaning.*scheduled, repeats weekly/);

  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
  const [options, choose] = sheet.mock.calls.at(-1)!;
  expect(options.options).toEqual(['Skip this one', 'Delete this and future', 'Cancel']);
  await act(() => choose(1));

  expect(await screen.findByText('Entry deleted')).toBeOnTheScreen();
  expect(await services.ledger.dayEntries(localDate('2026-10-05')).get()).toEqual([]);
  sheet.mockRestore();
});

test('AI harness: a typed description suggests its past category; tapping it fills Category', async () => {
  const user = userEvent.setup();
  const services = await createTestServices();
  const today = services.calendar.today();
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    day: today,
    description: 'Tacos El Güero',
  });
  await renderLedger(services);
  await user.type(screen.getByLabelText('Amount'), '90');
  await user.type(screen.getByPlaceholderText('Description (optional)'), 'tacos el guero');
  const chip = await screen.findByTestId('category-suggestion');
  expect(chip).toHaveAccessibleName(
    'Suggested category Food, 100 percent sure, from your history. Double tap to use it.',
  );
  await user.press(chip);
  expect(screen.getByRole('button', { name: 'Category, Food' })).toBeOnTheScreen();
  expect(screen.queryByTestId('category-suggestion')).toBeNull();
  await user.press(screen.getByRole('button', { name: 'Add expense' }));
  await screen.findByText('2 entries');
  const [latest] = await services.ledger.dayEntries(today).get();
  expect((await services.ledger.transaction(latest!.id).get())?.transaction.categorization).toEqual(
    {
      source: 'rule',
      confidence: 1,
      modelVersion: 'rules-1',
    },
  );
});
