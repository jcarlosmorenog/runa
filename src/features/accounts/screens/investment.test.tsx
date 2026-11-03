import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { ActionSheetIOS } from 'react-native';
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
import { EditAccountSheet } from './edit-account-sheet';
import { MoveMoneySheet } from './move-money-sheet';
import { NewAccountSheet } from './new-account-sheet';
import { RevalueSheet } from './revalue-sheet';
import { SellSheet } from './sell-sheet';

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

/** The native account sheet picks the option starting with `name`. */
const pickInSheet = (name: string) =>
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation((options, pick) =>
      pick(options.options.findIndex((o) => o.startsWith(name))),
    );

const balanceOf = async (services: Services, id: string) =>
  (await services.ledger.accountBalances().get()).find((b) => b.account.id === id)!.balance;

/** GBM (MXN, total value only) at 451,800.00. */
async function withGbm() {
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
  return services;
}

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

test('Sell: 10 VOO at 520 into cash shows the realized gain; never more than held; Undo', async () => {
  const services = await withSchwab();
  const user = await show(services, <SellSheet />, { id: 'acc-schwab' });
  expect(await screen.findByTestId('sell-holding')).toHaveTextContent(/VOO · 25 sh/);
  const price = screen.getByTestId('sell-price');
  expect(price).toHaveDisplayValue('512.00');
  await user.type(screen.getByTestId('sell-quantity'), '26');
  expect(screen.getByText('You have 25.')).toBeOnTheScreen();
  expect(screen.getByTestId('sell-confirm')).toBeDisabled();
  await user.clear(screen.getByTestId('sell-quantity'));
  await user.type(screen.getByTestId('sell-quantity'), '10');
  await user.clear(price);
  await user.type(price, '520');
  expect(screen.getByTestId('sell-summary')).toHaveTextContent(
    /10 × 520.00 = USD 5,200.00.*To cash in Schwab · 3,520.00 → 8,720.00/,
  );
  expect(screen.getByTestId('sell-gain')).toHaveTextContent(
    'Realized gain +728.00 · not in Net balance',
  );
  await user.press(screen.getByTestId('sell-confirm'));
  expect(await screen.findByText('Sold VOO · +728.00 realized')).toBeOnTheScreen();
  expect(await services.ledger.investment('acc-schwab').get()).toMatchObject({
    value: usd(16520),
    cash: usd(8720),
  });
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
  await user.press(screen.getByText('Undo'));
  expect((await services.ledger.investment('acc-schwab').get())?.cash).toEqual(usd(3520));
});

test('Buy paid from BBVA in MXN: You send, the calculated rate, BBVA pays the pesos', async () => {
  const services = await withSchwab();
  pickInSheet('BBVA');
  const user = await show(services, <BuySheet />, { id: 'acc-schwab' });
  await user.type(await screen.findByTestId('buy-symbol'), 'NVDA');
  await user.type(screen.getByTestId('buy-quantity'), '10');
  await user.type(screen.getByTestId('buy-price'), '180');
  await user.press(screen.getByTestId('buy-source-account'));
  await user.press(screen.getByTestId('buy-from'));
  expect(screen.getByTestId('buy-from')).toHaveTextContent(/BBVA Débito · MXN/);
  await user.type(screen.getByTestId('buy-send'), '33000');
  expect(screen.getByTestId('buy-rate')).toHaveTextContent(/1 USD = 18.33 MXN/);
  expect(screen.getByTestId('buy-summary')).toHaveTextContent(/From BBVA Débito · MXN 33,000.00/);
  const before = await balanceOf(services, ACCOUNTS.bbva);
  await user.press(screen.getByTestId('buy-confirm'));
  expect(await screen.findByText('Bought NVDA')).toBeOnTheScreen();
  expect((await balanceOf(services, ACCOUNTS.bbva)).amountMinor - before.amountMinor).toBe(
    -3300000,
  );
  expect((await services.ledger.investment('acc-schwab').get())?.value).toEqual(usd(18120));
});

test('Total value only: Add money · Withdraw replace Buy · Sell', async () => {
  const services = await withGbm();
  await show(services, <AccountDetailScreen accountId="acc-gbm" activity={null} />);
  expect(await screen.findByTestId('investment-add-money')).toBeOnTheScreen();
  expect(screen.getByTestId('investment-withdraw')).toBeOnTheScreen();
  expect(screen.queryByTestId('investment-buy')).toBeNull();
  expect(screen.queryByTestId('investment-sell')).toBeNull();
});

test('Add money from BBVA: a transfer into the investment, not a gain', async () => {
  const services = await withGbm();
  const user = await show(services, <MoveMoneySheet />, { id: 'acc-gbm', mode: 'add' });
  expect(await screen.findByTestId('move-account')).toHaveTextContent(/From.*BBVA Débito/);
  await user.type(screen.getByTestId('move-amount'), '10000');
  await user.press(screen.getByTestId('move-confirm'));
  expect(await screen.findByText('Money added')).toBeOnTheScreen();
  expect(await services.ledger.investment('acc-gbm').get()).toMatchObject({
    value: mxn(461800),
    gain: mxn(0),
  });
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
});

test('Withdraw to Wise in USD: You send · You receive with the calculated rate', async () => {
  const services = await withGbm();
  pickInSheet('Wise');
  const user = await show(services, <MoveMoneySheet />, { id: 'acc-gbm', mode: 'withdraw' });
  await user.press(await screen.findByTestId('move-account'));
  expect(screen.getByTestId('move-account')).toHaveTextContent(/To.*Wise · USD/);
  await user.type(screen.getByTestId('move-send'), '18420');
  await user.type(screen.getByTestId('move-receive'), '1000');
  expect(screen.getByTestId('move-rate')).toHaveTextContent(/1 USD = 18.42 MXN/);
  await user.press(screen.getByTestId('move-confirm'));
  expect(await screen.findByText('Money withdrawn')).toBeOnTheScreen();
  expect((await services.ledger.investment('acc-gbm').get())?.value).toEqual(mxn(433380));
  expect(await balanceOf(services, ACCOUNTS.wiseUsd)).toEqual(usd(1000));
});

test('Flow 5 H · Edit investment: name, institution; no holdings or value', async () => {
  const services = await withSchwab();
  const user = await show(services, <EditAccountSheet />, { id: 'acc-schwab' });
  expect(await screen.findByText('Edit Schwab')).toBeOnTheScreen();
  expect(screen.getByTestId('investment-institution')).toHaveDisplayValue('Charles Schwab');
  expect(screen.queryByTestId('investment-track')).toBeNull();
  expect(screen.queryByTestId('investment-cash')).toBeNull();
  expect(
    screen.getByText('Holdings and cash change with Buy, Sell and Revalue.'),
  ).toBeOnTheScreen();
  await user.clear(screen.getByTestId('investment-name'));
  await user.type(screen.getByTestId('investment-name'), 'Schwab IRA');
  await user.press(screen.getByTestId('investment-save'));
  expect(await screen.findByText('Account saved')).toBeOnTheScreen();
  const view = await services.ledger.investment('acc-schwab').get();
  expect(view?.account).toMatchObject({
    name: 'Schwab IRA',
    investmentTerms: { trackBy: 'holdings' },
  });
  expect(view?.value).toEqual(usd(16320));
});
