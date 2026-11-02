import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { AssetPurchaseSheet } from './asset-purchase-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => ({}),
  Stack: {
    Screen: () => null,
    Toolbar: Object.assign(({ children }: { children: ReactNode }) => <>{children}</>, {
      Menu: ({ children }: { children: ReactNode }) => <>{children}</>,
      MenuAction: () => null,
    }),
  },
}));
// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-19');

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

test('S4 · Flow 6: Mazda CX-5, 100,000 from BBVA + a 300,000 loan; review; save; Undo', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <AssetPurchaseSheet />);

  // 1 · What you bought
  expect(screen.getByText('1 of 5')).toBeOnTheScreen();
  expect(screen.getByTestId('purchase-next')).toBeDisabled();
  await user.type(screen.getByTestId('purchase-name'), 'Mazda CX-5');
  await user.type(screen.getByTestId('purchase-price'), '400000');
  await user.press(screen.getByTestId('purchase-next'));

  // 2 · How you paid: down payment from BBVA, the loan is the rest (estimate).
  expect(await screen.findByTestId('purchase-chip')).toHaveTextContent(
    'Mazda CX-5 · MXN 400,000.00',
  );
  expect(screen.getByTestId('purchase-from')).toHaveTextContent(/BBVA Débito/);
  // Until a down payment is typed, the loan estimate covers the whole price.
  expect(screen.getByTestId('purchase-covered')).toHaveTextContent(/Savings 0 · Loan 400,000/);
  await user.type(screen.getByTestId('purchase-down'), '100000');
  expect(screen.getByTestId('purchase-loan-amount').props.placeholder).toBe('300,000.00');
  expect(screen.getByTestId('purchase-covered')).toHaveTextContent(
    /Covered MXN 400,000.00 of 400,000.00.*Savings 100,000 · Loan 300,000/,
  );
  expect(screen.getByText('BBVA Débito will be at −100,000.00 after this.')).toBeOnTheScreen();
  await user.press(screen.getByTestId('purchase-next'));

  // 3 · Loan: 12.5 % + VAT over 60 months → 7,058.48 (golden).
  expect(screen.getByTestId('purchase-loan-name')).toHaveDisplayValue('Mazda CX-5 loan');
  await user.type(screen.getByTestId('purchase-lender'), 'BBVA');
  await user.type(screen.getByTestId('purchase-rate'), '12.5');
  expect(screen.getByTestId('purchase-preview')).toHaveTextContent(
    /Monthly payment ≈ MXN 7,058.48 · 60 payments · last on 19 Oct 2031/,
  );
  expect(screen.getByTestId('purchase-preview')).toHaveTextContent(
    /19 Nov 2026 · Principal 3,433.48 · Interest 3,125.00 · VAT 500.00/,
  );
  await user.press(screen.getByTestId('purchase-next'));

  // Fees (optional): Skip until one is added.
  expect(screen.getByText('4 of 5')).toBeOnTheScreen();
  expect(screen.getByTestId('purchase-next')).toHaveTextContent('Skip');
  await user.press(screen.getByTestId('purchase-next'));

  // 5 · Review
  expect(screen.getByTestId('purchase-summary')).toHaveTextContent(
    'You bought Mazda CX-5 for MXN 400,000.00 on 19 Oct 2026: 100,000.00 from BBVA Débito and 300,000.00 with a BBVA loan over 60 months.',
  );
  expect(screen.getByTestId('purchase-change-asset')).toHaveTextContent(
    /Mazda CX-5.*New asset · Vehicle.*\+400,000.00/,
  );
  expect(screen.getByTestId('purchase-change-from')).toHaveTextContent(/BBVA Débito.*−100,000.00/);
  expect(screen.getByTestId('purchase-change-loan')).toHaveTextContent(
    /Mazda CX-5 loan.*New loan · BBVA.*−300,000.00/,
  );
  expect(screen.getByLabelText('Net worth: no change')).toBeOnTheScreen();
  expect(screen.getByTestId('purchase-review-loan')).toHaveTextContent(
    '60 payments of ≈ MXN 7,058.48 · first on 19 Nov 2026 · from BBVA Débito',
  );

  await user.press(screen.getByTestId('purchase-save'));
  expect(await screen.findByText('Purchase saved')).toBeOnTheScreen();
  const accounts = await services.accounts.listAccounts();
  const car = accounts.find((a) => a.name === 'Mazda CX-5')!;
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/accounts/[id]',
    params: { id: car.id },
  });
  const loan = accounts.find((a) => a.name === 'Mazda CX-5 loan')!;
  expect(await services.ledger.loan(loan.id).get()).toMatchObject({ owed: mxn(300000), left: 60 });
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));

  await user.press(screen.getByText('Undo'));
  expect(await screen.findByText('Purchase removed')).toBeOnTheScreen();
  expect((await services.accounts.listAccounts()).some((a) => a.name === 'Mazda CX-5')).toBe(false);
});

test('Fees: 6,000 added to the loan grows it; the review shows Net worth −6,000.00, the fees', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <AssetPurchaseSheet />);
  await user.type(screen.getByTestId('purchase-name'), 'Mazda CX-5');
  await user.type(screen.getByTestId('purchase-price'), '400000');
  await user.press(screen.getByTestId('purchase-next'));
  await user.type(screen.getByTestId('purchase-down'), '100000');
  await user.press(screen.getByTestId('purchase-next'));
  await user.type(screen.getByTestId('purchase-rate'), '12.5');
  await user.press(screen.getByTestId('purchase-next'));

  await user.press(screen.getByTestId('purchase-add-fee'));
  expect(screen.getByTestId('purchase-fee-name-0')).toHaveDisplayValue('Opening commission');
  await user.type(screen.getByTestId('purchase-fee-amount-0'), '6000');
  await user.press(screen.getByTestId('purchase-fee-paid-0-loan'));
  expect(screen.getByTestId('purchase-next')).toHaveTextContent('Next');
  await user.press(screen.getByTestId('purchase-next'));

  expect(screen.getByTestId('purchase-change-loan')).toHaveTextContent(/−306,000.00/);
  expect(screen.getByTestId('purchase-change-fees')).toHaveTextContent(
    /Fees.*Opening commission · Expense.*−6,000.00/,
  );
  expect(screen.getByTestId('purchase-effect')).toHaveTextContent(
    /Net worth−6,000.00, the fees.*Net balance−6,000.00, the fees/,
  );
  expect(screen.getByTestId('purchase-summary')).toHaveTextContent(
    /Opening commission 6,000.00 added to the loan\./,
  );
  await user.press(screen.getByTestId('purchase-save'));
  expect(await screen.findByText('Purchase saved')).toBeOnTheScreen();
  expect((await services.ledger.monthToDate(TODAY).get()).expenses).toEqual(mxn(6000));
});

test('Paid in full skips the Loan step; the asset detail shows value, since purchase, linked loan', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <AssetPurchaseSheet />);
  await user.type(screen.getByTestId('purchase-name'), 'Piano');
  await user.press(screen.getByTestId('purchase-kind-other'));
  await user.type(screen.getByTestId('purchase-price'), '50000');
  await user.press(screen.getByTestId('purchase-next'));
  await user.press(screen.getByTestId('purchase-pay-full'));
  expect(screen.getByText('2 of 4')).toBeOnTheScreen();
  expect(screen.getByTestId('purchase-covered')).toHaveTextContent(
    /Covered MXN 50,000.00 of 50,000.00/,
  );
  await user.press(screen.getByTestId('purchase-next'));
  await user.press(screen.getByTestId('purchase-next'));
  expect(screen.getByText('4 of 4')).toBeOnTheScreen();
  expect(screen.queryByTestId('purchase-review-loan')).toBeNull();
  await user.press(screen.getByTestId('purchase-save'));
  expect(await screen.findByText('Purchase saved')).toBeOnTheScreen();

  // The S4 purchase, saved directly, then its asset detail.
  await services.recordAssetPurchase({
    assetId: 'acc-car',
    purchaseId: 'tx-car',
    name: 'Mazda CX-5',
    kind: 'vehicle',
    currency: mxn(0).currency,
    price: mxn(400000),
    purchasedOn: TODAY,
    icon: 'car-front',
    color: 'gray',
    downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(100000) },
    fees: [],
    loan: {
      id: 'acc-loan',
      scheduleId: 'sch-loan',
      name: 'Crédito Mazda',
      lender: null,
      amount: mxn(300000),
      annualRate: '0.125',
      vatOnInterest: true,
      months: 60,
      firstPaymentOn: localDate('2026-11-19'),
      payFromAccountId: ACCOUNTS.bbva,
      paidOutside: false,
      color: 'pink',
    },
  });
  screen.unmount();
  const detail = await show(services, <AccountDetailScreen accountId="acc-car" activity={null} />);
  expect(await screen.findByTestId('asset-value')).toHaveTextContent('400,000.00MXN');
  expect(screen.getByText('your estimate · bought 19 Oct')).toBeOnTheScreen();
  expect(screen.getByTestId('asset-since')).toHaveTextContent(/Bought for 400,000 · 0 %/);
  expect(screen.getByTestId('asset-linked-loan')).toHaveTextContent(
    /Crédito Mazda · 300,000.00 left/,
  );
  await detail.press(screen.getByTestId('asset-linked-loan'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/accounts/[id]',
    params: { id: 'acc-loan' },
  });
});
