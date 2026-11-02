import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, USD, mxn, usd } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { BuySheet } from './buy-sheet';
import { NewAccountSheet } from './new-account-sheet';
import { RevalueSheet } from './revalue-sheet';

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
const TODAY = localDate('2026-10-14');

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

/** Schwab (USD): 25 VOO at 447.20 average, now 512; 3,520.00 cash. */
async function withSchwab() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.createInvestment({
    id: 'acc-schwab',
    openingId: 'open-schwab',
    name: 'Schwab',
    institution: 'Charles Schwab',
    currency: USD,
    trackBy: 'holdings',
    holdings: [{ symbol: 'VOO', quantity: '25', averageCost: '447.20', price: '512' }],
    cash: usd(3520),
    color: 'teal',
  });
  return services;
}

beforeEach(() => jest.clearAllMocks());

test('Flow 5 B · Investment: holdings + cash; Add opens it at today’s value', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <NewAccountSheet />);
  await user.press(screen.getByTestId('new-investment'));
  await user.type(screen.getByTestId('investment-name'), 'Schwab');
  await user.press(screen.getByTestId('investment-currency-USD'));
  await user.press(screen.getByTestId('investment-add-holding'));
  await user.type(screen.getByTestId('investment-symbol-0'), 'voo');
  await user.type(screen.getByTestId('investment-quantity-0'), '25');
  await user.type(screen.getByTestId('investment-cost-0'), '447.20');
  await user.type(screen.getByTestId('investment-price-0'), '512');
  expect(screen.getByTestId('investment-holding-0')).toHaveTextContent(/Value USD 12,800.00/);
  await user.type(screen.getByTestId('investment-cash'), '3520');
  await user.press(screen.getByTestId('investment-add'));
  expect(mockRouter.back).toHaveBeenCalled();
  const schwab = (await services.accounts.listAccounts()).find((a) => a.name === 'Schwab')!;
  expect(await services.ledger.investment(schwab.id).get()).toMatchObject({
    value: usd(16320),
    cash: usd(3520),
  });
});

test('Flow 5 F: value, gain since cost, holdings and cash', async () => {
  const services = await withSchwab();
  await show(services, <AccountDetailScreen accountId="acc-schwab" activity={null} />);
  expect(await screen.findByTestId('investment-value')).toHaveTextContent('16,320.00USD');
  expect(screen.getByTestId('investment-gain')).toHaveTextContent('+1,620.00 (+14.5 %) since cost');
  expect(screen.getByTestId('holding-VOO')).toHaveTextContent(
    /VOO.*25 sh · avg 447.20 · price 512.00.*12,800.00.*\+1,620.00 · \+14.5 %/,
  );
  expect(screen.getByTestId('investment-cash')).toHaveTextContent(
    /Cash.*Available to buy.*3,520.00/,
  );
});

test('S5 · Buy: 10 NVDA at 180 from Wise USD; no Net balance; Undo', async () => {
  const services = await withSchwab();
  const user = await show(services, <BuySheet />, { id: 'acc-schwab' });
  await user.type(await screen.findByTestId('buy-symbol'), 'nvda');
  await user.type(screen.getByTestId('buy-quantity'), '10');
  await user.type(screen.getByTestId('buy-price'), '180');
  expect(screen.getByTestId('buy-summary')).toHaveTextContent(
    /10 × 180.00 = USD 1,800.00.*From cash in Schwab · 3,520.00 → 1,720.00/,
  );
  await user.press(screen.getByTestId('buy-source-account'));
  expect(screen.getByTestId('buy-from')).toHaveTextContent(/Wise/);
  expect(screen.getByTestId('buy-summary')).toHaveTextContent(/From Wise/);
  await user.press(screen.getByTestId('buy-confirm'));
  expect(await screen.findByText('Bought NVDA')).toBeOnTheScreen();
  const view = await services.ledger.investment('acc-schwab').get();
  expect(view?.holdings.map((h) => h.symbol)).toEqual(['VOO', 'NVDA']);
  const wise = (await services.ledger.accountBalances().get()).find(
    (b) => b.account.id === ACCOUNTS.wiseUsd,
  );
  expect(wise?.balance).toEqual(usd(-1800));
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));

  await user.press(screen.getByText('Undo'));
  expect((await services.ledger.investment('acc-schwab').get())?.holdings).toHaveLength(1);
});

test('Revalue: prices prefilled; VOO 512 → 524 previews +300.00; Save', async () => {
  const services = await withSchwab();
  const user = await show(services, <RevalueSheet />, { id: 'acc-schwab' });
  const price = await screen.findByTestId('revalue-price-VOO');
  expect(price).toHaveDisplayValue('512.00');
  expect(screen.getByTestId('revalue-save')).toBeDisabled();
  await user.clear(price);
  await user.type(price, '524');
  expect(screen.getByTestId('revalue-preview')).toHaveTextContent(
    /Value 16,320.00 → 16,620.00.*\+300.00 · as of 14 Oct/,
  );
  await user.press(screen.getByTestId('revalue-save'));
  expect(await screen.findByText('Revalued')).toBeOnTheScreen();
  expect(await services.ledger.investment('acc-schwab').get()).toMatchObject({
    value: usd(16620),
    gain: usd(1920),
  });
});

test('Total value only: one value, Revalue sets it, the history lists it', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.createInvestment({
    id: 'acc-gbm',
    openingId: 'open-gbm',
    name: 'GBM Portfolio',
    institution: 'GBM',
    currency: mxn(0).currency,
    trackBy: 'total',
    holdings: [],
    cash: mxn(451800),
    color: 'teal',
  });
  await services.revalueInvestment({
    id: 'tx-r',
    accountId: 'acc-gbm',
    occurredOn: TODAY,
    prices: [],
    total: mxn(458000),
  });
  await show(services, <AccountDetailScreen accountId="acc-gbm" activity={null} />);
  expect(await screen.findByText('GBM · MXN · total value only')).toBeOnTheScreen();
  expect(screen.getByTestId('investment-gain')).toHaveTextContent('+6,200.00 (+1.4 %) since cost');
  expect(screen.getByTestId('investment-revaluations')).toHaveTextContent(
    /14 Oct 2026.*458,000.00.*\+6,200.00/,
  );
  expect(screen.queryByTestId('investment-buy')).toBeNull();
});
