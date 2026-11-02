import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { Alert } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { PurchaseSheet } from './purchase-sheet';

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

async function withPurchase() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.recordAssetPurchase({
    assetId: 'acc-car',
    purchaseId: 'tx-car',
    name: 'Mazda CX-5',
    kind: 'vehicle',
    currency: MXN,
    price: mxn(400000),
    purchasedOn: TODAY,
    icon: 'car-front',
    color: 'gray',
    downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(100000) },
    fees: [],
    loan: {
      id: 'acc-loan',
      scheduleId: 'sch-loan',
      name: 'Mazda CX-5 loan',
      lender: 'BBVA',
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
  return services;
}

beforeEach(() => jest.clearAllMocks());

test('Flow 6 H: what changed, links, re-date + description; Delete removes it all', async () => {
  const services = await withPurchase();
  const user = await show(services, <PurchaseSheet />, { id: 'tx-car' });
  expect(await screen.findByText('Asset purchase · 19 Oct 2026')).toBeOnTheScreen();
  expect(screen.getByTestId('purchase-detail-acc-car')).toHaveTextContent(/Mazda CX-5\+400,000.00/);
  expect(screen.getByTestId(`purchase-detail-${ACCOUNTS.bbva}`)).toHaveTextContent(/−100,000.00/);
  expect(screen.getByTestId('purchase-detail-acc-loan')).toHaveTextContent(/−300,000.00/);

  await user.press(screen.getByTestId('purchase-open-loan'));
  expect(mockRouter.navigate).toHaveBeenCalledWith({
    pathname: '/accounts/[id]',
    params: { id: 'acc-loan' },
  });

  expect(screen.getByTestId('purchase-detail-save')).toBeDisabled();
  await user.type(screen.getByTestId('purchase-detail-description'), 'Agencia Mazda');
  await user.press(screen.getByTestId('purchase-detail-save'));
  expect((await services.ledger.transaction('tx-car').get())?.transaction.description).toBe(
    'Agencia Mazda',
  );

  const alert = jest.spyOn(Alert, 'alert');
  await user.press(screen.getByTestId('purchase-delete'));
  const buttons = alert.mock.calls[0]![2]!;
  await buttons.find((b) => b.style === 'destructive')!.onPress!();
  expect(await screen.findByText('Purchase removed')).toBeOnTheScreen();
  expect(await services.accounts.getAccount('acc-car')).toBeNull();
});

test('the loan shows what it bought', async () => {
  const services = await withPurchase();
  const user = await show(services, <AccountDetailScreen accountId="acc-loan" activity={null} />);
  expect(await screen.findByTestId('loan-bought-with')).toHaveTextContent(
    'Bought with Mazda CX-5 · 400,000',
  );
  await user.press(screen.getByTestId('loan-bought-with'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/accounts/[id]',
    params: { id: 'acc-car' },
  });
});
