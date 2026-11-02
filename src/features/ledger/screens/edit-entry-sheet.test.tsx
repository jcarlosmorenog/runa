import { act, render, screen, userEvent } from '@testing-library/react-native';
import { ActionSheetIOS } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { ACCOUNTS, CATEGORIES, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useEditStore } from '../state/edit-store';
import { EditEntrySheet } from './edit-entry-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-14');

async function openSheet(services: Services, id: string) {
  mockParams = { id };
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>
          <EditEntrySheet />
        </ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  await screen.findByTestId('edit-sheet');
  return userEvent.setup();
}

async function withTacos() {
  const services = await createTestServices();
  const saved = await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: 'Tacos El Güero',
    day: TODAY,
  });
  return { services, saved };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  useEditStore.setState({ entryId: null });
});

describe('Edit sheet (Flow 2 D)', () => {
  test('opens with the entry; Save stays off until something changes', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);

    expect(screen.getByLabelText('Amount')).toHaveDisplayValue('250.00');
    expect(screen.getByRole('button', { name: 'Account, BBVA Débito · MXN' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Category, Food' })).toBeOnTheScreen();
    expect(screen.getByText(/TXN #1 · Last edited/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '300');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  test('Save rebuilds the entry, keeps its number and closes', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);

    await user.clear(screen.getByLabelText('Amount'));
    await user.type(screen.getByLabelText('Amount'), '300');
    await user.press(screen.getByRole('button', { name: 'Status, Cleared' }));
    // The status menu: Pending · Cleared · Cancel.
    const [, choose] = (ActionSheetIOS.showActionSheetWithOptions as jest.Mock).mock.calls.at(-1)!;
    await act(() => choose(0));
    await user.press(screen.getByRole('button', { name: 'Save' }));

    expect(mockRouter.back).toHaveBeenCalled();
    const after = await services.ledger.transaction(saved.id).get();
    expect(after?.transaction).toMatchObject({ seq: saved.seq, status: 'pending' });
    expect(after?.transaction.postings.map((p) => p.amount)).toEqual([mxn(-300), mxn(300)]);
  });

  test('a zero amount shows an inline error instead of saving', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);
    await user.clear(screen.getByLabelText('Amount'));
    await user.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByTestId('amount-error')).toHaveTextContent('Enter an amount greater than 0.');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  test('Expense → Transfer asks for To before saving (Flow 3 E)', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);
    await user.press(screen.getByRole('tab', { name: 'Transfer' }));
    expect(screen.getByRole('button', { name: 'From, BBVA Débito · MXN' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Choose an account to send the money to.')).toBeOnTheScreen();

    await act(() => useEditStore.getState().setToAccountId(ACCOUNTS.cash));
    await user.press(screen.getByRole('button', { name: 'Save' }));
    const after = await services.ledger.transaction(saved.id).get();
    expect(after?.transaction).toMatchObject({ kind: 'transfer', labelCategoryId: 'lbl-transfer' });
  });

  test('Cancel with changes asks to discard; without changes it just closes', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);
    await user.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(ActionSheetIOS.showActionSheetWithOptions).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('Description (optional)'), '!');
    await user.press(screen.getByRole('button', { name: 'Cancel' }));
    const [options, choose] = (
      ActionSheetIOS.showActionSheetWithOptions as jest.Mock
    ).mock.calls.at(-1)!;
    expect(options).toMatchObject({
      title: 'Discard changes?',
      options: ['Discard changes', 'Keep editing'],
    });
    await act(() => choose(1)); // Keep editing
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  test('Delete confirms, removes it and offers Undo', async () => {
    const { services, saved } = await withTacos();
    const user = await openSheet(services, saved.id);
    await user.press(screen.getByRole('button', { name: 'Delete transaction' }));
    const [options, choose] = (
      ActionSheetIOS.showActionSheetWithOptions as jest.Mock
    ).mock.calls.at(-1)!;
    expect(options.title).toBe('Delete this transaction?');
    await act(() => choose(0));

    expect(await services.ledger.transaction(saved.id).get()).toBeNull();
    expect(mockRouter.back).toHaveBeenCalled();
    await user.press(await screen.findByRole('button', { name: 'Undo' }));
    expect(await services.ledger.transaction(saved.id).get()).not.toBeNull();
  });

  test('an exchange edits Sent and Received; the rate follows', async () => {
    const services = await createTestServices();
    const saved = await services.recordTransfer({
      fromAccountId: ACCOUNTS.wiseUsd,
      toAccountId: ACCOUNTS.bbva,
      amount: { amountMinor: 100000, currency: 'USD' as never },
      received: mxn(18420),
      description: '',
      day: TODAY,
    });
    const user = await openSheet(services, saved.id);
    expect(screen.getByRole('button', { name: 'Label, Currency exchange' })).toBeOnTheScreen();
    expect(screen.getByText('18.42')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('Received'));
    await user.type(screen.getByLabelText('Received'), '18500');
    expect(screen.getByText('18.50')).toBeOnTheScreen();
  });
});

describe('Edit sheet · Installments (Flow 2 D, S3)', () => {
  async function withCardPurchase(day = TODAY) {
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
    const saved = await services.recordEntry({
      kind: 'expense',
      accountId: 'acc-oro',
      categoryId: CATEGORIES.food,
      amount: mxn(12000),
      description: 'TV',
      day,
      installments: 12,
    });
    return { services, saved };
  }

  test('before the first installment is billed, the months can change', async () => {
    const { services, saved } = await withCardPurchase();
    const user = await openSheet(services, saved.id);
    expect(screen.getByTestId('edit-installments')).toHaveTextContent(/12 MSI · 0 of 12 billed/);
    await user.press(screen.getByTestId('edit-installments'));
    const [{ options }, choose] = (
      ActionSheetIOS.showActionSheetWithOptions as jest.Mock
    ).mock.calls.at(-1)!;
    await act(() => choose((options as string[]).indexOf('6 months')));
    await user.press(screen.getByRole('button', { name: 'Save' }));
    const stored = await services.ledger.transaction(saved.id).get();
    expect(stored?.transaction.installments?.months).toBe(6);
  });

  test('once an installment is billed, the row is locked', async () => {
    const { services, saved } = await withCardPurchase(localDate('2026-08-10'));
    await openSheet(services, saved.id);
    expect(screen.getByTestId('edit-installments')).toHaveTextContent(/12 MSI · 2 of 12 billed/);
    expect(
      screen.getByText("Can't change after the first installment is billed."),
    ).toBeOnTheScreen();
  });
});
