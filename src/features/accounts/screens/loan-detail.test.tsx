import { render, screen, userEvent, within } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { fixedPayment } from '@/domain/finance';
import { localDate } from '@/domain/time';
import { formatAmount } from '@/shared/format';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { ExtraPaymentSheet } from './extra-payment-sheet';
import { LoanAmortizationScreen } from './loan-amortization-screen';
import { LoanTermsSheet } from './loan-terms-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  Stack: {
    Screen: () => null,
    Toolbar: Object.assign(({ children }: { children: ReactNode }) => <>{children}</>, {
      Menu: ({ children }: { children: ReactNode }) => <>{children}</>,
      MenuAction: ({ children }: { children: ReactNode }) => {
        const { Text: MockText } = jest.requireActual('react-native');
        return <MockText>{children}</MockText>;
      },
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
const LOAN = 'acc-loan';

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

/** Crédito Auto as in S10: 274,000 left at 12.5 % + VAT, 36 of 60 left, next on 15 Nov. */
async function withLoan() {
  const services = await createTestServices({
    calendar: new FakeCalendar(localDate('2026-11-02')),
  });
  await services.createLoan({
    id: LOAN,
    openingId: 'open-loan',
    scheduleId: 'sch-loan',
    name: 'Crédito Auto',
    institution: 'BBVA',
    currency: MXN,
    owed: mxn(274000),
    annualRate: '0.125',
    vatOnInterest: true,
    paymentsLeft: 36,
    totalPayments: 60,
    nextPaymentOn: localDate('2026-11-15'),
    payFromAccountId: ACCOUNTS.bbva,
    color: 'pink',
  });
  return services;
}

const DETAIL = <AccountDetailScreen accountId={LOAN} activity={null} />;

beforeEach(() => jest.clearAllMocks());

test('Flow 5 E: remaining principal, progress, the next payment and its split, totals', async () => {
  const services = await withLoan();
  const user = await show(services, DETAIL);

  expect(await screen.findByText('BBVA · MXN · 12.5 % yearly · VAT on interest')).toBeOnTheScreen();
  expect(screen.getByTestId('loan-remaining')).toHaveTextContent('274,000.00MXN');
  expect(screen.getByTestId('loan-progress')).toHaveTextContent('24 of 60 paid · ends Oct 2029');
  const next = screen.getByTestId('loan-next');
  expect(next).toHaveTextContent(/Scheduled · in 13 days · 15 Nov/);
  expect(screen.getByTestId('loan-next-amount')).toHaveTextContent('9,431.35MXN');
  expect(within(next).getByLabelText('Principal 6,120.51')).toBeOnTheScreen();
  expect(within(next).getByLabelText('Interest 2,854.17')).toBeOnTheScreen();
  expect(within(next).getByLabelText('VAT 456.67')).toBeOnTheScreen();
  expect(screen.getByTestId('loan-interest-paid')).toHaveTextContent('0.00');
  expect(screen.getByTestId('loan-interest-left')).toHaveTextContent(/^≈ /);
  // The menu: Edit terms, and Delete while no payment was made.
  expect(screen.getByText('Edit terms')).toBeOnTheScreen();
  expect(screen.getByText('Delete loan')).toBeOnTheScreen();

  await user.press(screen.getByTestId('loan-pay'));
  const view = await services.ledger.loan(LOAN).get();
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/confirm',
    params: { id: view!.next!.id },
  });
  await user.press(screen.getByTestId('loan-table-link'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/accounts/amortization',
    params: { id: LOAN },
  });
});

test('Amortization: rows from payment 25, the next one first; each with its split', async () => {
  const services = await withLoan();
  await show(services, <LoanAmortizationScreen accountId={LOAN} />);
  expect(await screen.findByText('MXN · 36 payments')).toBeOnTheScreen();
  expect(screen.getByTestId('loan-row-25')).toHaveTextContent(
    /25Nov 20269,431.356,120.512,854.17456.67267,879.49/,
  );
  expect(screen.getByTestId('loan-row-60')).toHaveTextContent(/Oct 2029.*0\.00$/);
});

test('S11: an extra payment previews both options; reduce payment pays less; Undo', async () => {
  const services = await withLoan();
  const user = await show(services, <ExtraPaymentSheet />, { id: LOAN });

  await user.type(await screen.findByTestId('extra-amount'), '20000');
  expect(screen.getByTestId('extra-from')).toHaveTextContent(/BBVA Débito/);
  expect(screen.getByTestId('extra-term')).toHaveTextContent(/Oct 2029 → .* 20\d\d.*saves MXN/);
  const smaller = fixedPayment(mxn(254000), '0.125', '0.16', 36);
  expect(screen.getByTestId('extra-payment')).toHaveTextContent(
    /9,431\.35 → 8,742\.93 \/ mo.*saves MXN/,
  );
  expect(screen.getByText('All of it goes to principal. Not an expense.')).toBeOnTheScreen();

  await user.press(screen.getByTestId('extra-payment'));
  await user.press(screen.getByTestId('extra-pay'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Extra payment added · schedule updated')).toBeOnTheScreen();
  let view = await services.ledger.loan(LOAN).get();
  expect(view).toMatchObject({ owed: mxn(254000), left: 36, terms: { payment: smaller } });
  expect((await services.ledger.monthToDate(localDate('2026-11-02')).get()).net).toEqual(mxn(0));

  await user.press(screen.getByText('Undo'));
  view = await services.ledger.loan(LOAN).get();
  expect(view).toMatchObject({ owed: mxn(274000), terms: { payment: mxn('9431.35') } });
});

test('S11: more than is owed is refused; paying it all says it pays off the loan', async () => {
  const services = await withLoan();
  const user = await show(services, <ExtraPaymentSheet />, { id: LOAN });
  const amount = await screen.findByTestId('extra-amount');
  await user.type(amount, '300000');
  expect(screen.getByText('Only MXN 274,000.00 is left to pay.')).toBeOnTheScreen();
  expect(screen.getByTestId('extra-pay')).toBeDisabled();

  await user.clear(amount);
  await user.type(amount, '274000');
  expect(screen.getByTestId('extra-pays-off')).toBeOnTheScreen();
});

test('Paid off: 0.00 in green, the totals, Archive loan', async () => {
  const services = await withLoan();
  await services.recordExtraPayment({
    id: 'extra-all',
    loanAccountId: LOAN,
    fromAccountId: ACCOUNTS.bbva,
    amount: mxn(274000),
    occurredOn: localDate('2026-11-02'),
    apply: 'term',
  });
  await show(services, DETAIL);
  expect(await screen.findByText('Loan paid off')).toBeOnTheScreen();
  expect(screen.getByTestId('loan-remaining')).toHaveTextContent('0.00MXN');
  expect(screen.getByText('Total interest paid 0.00 · VAT 0.00')).toBeOnTheScreen();
  expect(screen.getByTestId('loan-archive')).toBeOnTheScreen();
  expect(screen.queryByTestId('loan-next')).toBeNull();
  expect(screen.queryByText('Edit terms')).toBeNull();
});

test('Edit terms: the preview shows before → after; Save re-plans the payments left', async () => {
  const services = await withLoan();
  const user = await show(services, <LoanTermsSheet />, { id: LOAN });
  const rate = await screen.findByTestId('terms-rate');
  expect(rate).toHaveDisplayValue('12.5');
  expect(screen.getByTestId('terms-left')).toHaveDisplayValue('36');

  await user.clear(rate);
  await user.type(rate, '11');
  const preview = screen.getByTestId('terms-preview');
  const lower = fixedPayment(mxn(274000), '0.11', '0.16', 36);
  expect(preview).toHaveTextContent(/From the next payment · 15 Nov/);
  expect(preview).toHaveTextContent(
    new RegExp(`9,431\\.35 → ${formatAmount(lower, 'negativeOnly').replace('.', '\\.')}`),
  );
  expect(preview).toHaveTextContent(/Oct 2029 \(no change\)/);

  await user.press(screen.getByTestId('terms-save'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Terms updated · schedule updated')).toBeOnTheScreen();
  const view = await services.ledger.loan(LOAN).get();
  expect(view?.terms).toMatchObject({ annualRate: '0.11', payment: lower, totalPayments: 60 });
  expect(view?.next?.split?.interest).toEqual(mxn('2511.67'));
});
