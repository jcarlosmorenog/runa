import { render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, MXN, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AccountDetailScreen } from './account-detail-screen';
import { AssetRevalueSheet } from './asset-revalue-sheet';
import { AssetSaleSheet } from './asset-sale-sheet';
import { EditAccountSheet } from './edit-account-sheet';
import { LendMoreSheet } from './lend-more-sheet';
import { NewAccountSheet } from './new-account-sheet';
import { RepaymentSheet } from './repayment-sheet';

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

/** Mazda CX-5 at 312,540 (your estimate), bought for 400,000 on 1 Mar. */
async function withCar() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.createAsset({
    id: 'acc-car',
    openingId: 'open-car',
    name: 'Mazda CX-5',
    kind: 'vehicle',
    currency: MXN,
    value: mxn(312540),
    acquiredOn: localDate('2026-03-01'),
    purchasePrice: mxn(400000),
    color: 'orange',
  });
  return services;
}

beforeEach(() => jest.clearAllMocks());

test('Flow 5 B · Asset: kind, your estimate, purchase price; Add opens it at that value', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <NewAccountSheet />);
  await user.press(screen.getByTestId('new-asset'));
  expect(screen.getByTestId('asset-save')).toBeDisabled();
  await user.type(screen.getByTestId('asset-name'), 'Casa Coyoacán');
  await user.press(screen.getByTestId('asset-kind-real_estate'));
  await user.type(screen.getByTestId('asset-value-input'), '2500000');
  expect(screen.queryByText('Bought on')).toBeNull();
  await user.type(screen.getByTestId('asset-price'), '1800000');
  expect(screen.getByText('Bought on')).toBeOnTheScreen();
  await user.press(screen.getByTestId('asset-add'));
  expect(mockRouter.back).toHaveBeenCalled();
  const house = (await services.accounts.listAccounts()).find((a) => a.name === 'Casa Coyoacán')!;
  expect(house).toMatchObject({ type: 'asset', icon: 'house' });
  expect(house.assetTerms).toMatchObject({
    kind: 'real_estate',
    purchasePrice: mxn(1800000),
    acquiredOn: TODAY,
  });
  expect((await services.ledger.asset(house.id).get())?.value).toEqual(mxn(2500000));
});

test('Flow 5 G: value, since purchase, history with a step chart, Revalue · Sell', async () => {
  const services = await withCar();
  await services.revalueAsset({
    id: 'tx-r',
    accountId: 'acc-car',
    value: mxn(300000),
    occurredOn: TODAY,
    note: 'Libro Azul',
  });
  await show(services, <AccountDetailScreen accountId="acc-car" activity={null} />);
  expect(await screen.findByTestId('asset-value')).toHaveTextContent('300,000.00MXN');
  expect(screen.getByText('your estimate · revalued 14 Oct')).toBeOnTheScreen();
  expect(screen.getByTestId('asset-since')).toHaveTextContent(/Bought for 400,000 · −25 %/);
  expect(screen.getByTestId('asset-chart')).toBeOnTheScreen();
  expect(screen.getByTestId('asset-history-0')).toHaveTextContent(
    /Libro Azul.*14 Oct 2026.*300,000.00.*−12,540.00/,
  );
  expect(screen.getByTestId('asset-history-1')).toHaveTextContent(/Value when added.*312,540.00/);
  expect(screen.getByTestId('asset-revalue')).toBeOnTheScreen();
  expect(screen.getByTestId('asset-sell')).toBeOnTheScreen();
});

test('Revalue: the new estimate previews the change; Save; Undo', async () => {
  const services = await withCar();
  const user = await show(services, <AssetRevalueSheet />, { id: 'acc-car' });
  expect(await screen.findByTestId('asset-revalue-save')).toBeDisabled();
  await user.type(screen.getByTestId('asset-revalue-value'), '320000');
  expect(screen.getByTestId('asset-revalue-preview')).toHaveTextContent(
    /Value 312,540.00 → 320,000.00.*\+7,460.00 · as of 14 Oct/,
  );
  await user.press(screen.getByTestId('asset-revalue-save'));
  expect(await screen.findByText('Revalued')).toBeOnTheScreen();
  expect((await services.ledger.asset('acc-car').get())?.value).toEqual(mxn(320000));
  await user.press(screen.getByText('Undo'));
  expect((await services.ledger.asset('acc-car').get())?.value).toEqual(mxn(312540));
});

test('Sell / close: 300,000 into BBVA previews −12,540; the asset is archived; Undo reopens it', async () => {
  const services = await withCar();
  const user = await show(services, <AssetSaleSheet />, { id: 'acc-car' });
  expect(await screen.findByTestId('asset-sale-preview')).toHaveTextContent(
    /Value 312,540.00 → closed with nothing back.*−312,540.00 difference/,
  );
  await user.type(screen.getByTestId('asset-sale-received'), '300000');
  expect(screen.getByTestId('asset-sale-into')).toHaveTextContent(/BBVA Débito/);
  expect(screen.getByTestId('asset-sale-preview')).toHaveTextContent(
    /Value 312,540.00 → sold for 300,000.00.*−12,540.00 difference · not in Net balance/,
  );
  await user.press(screen.getByTestId('asset-sale-confirm'));
  expect(await screen.findByText('Mazda CX-5 sold · archived')).toBeOnTheScreen();
  const sold = await services.ledger.asset('acc-car').get();
  expect(sold?.account.archived).toBe(true);
  expect(sold?.sale?.into?.id).toBe(ACCOUNTS.bbva);
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
  await user.press(screen.getByText('Undo'));
  expect((await services.ledger.asset('acc-car').get())?.account.archived).toBe(false);
});

test('a sold asset shows how it ended instead of its actions', async () => {
  const services = await withCar();
  await services.sellAsset({
    id: 'tx-sale',
    accountId: 'acc-car',
    received: mxn(300000),
    intoAccountId: ACCOUNTS.bbva,
    occurredOn: TODAY,
  });
  await show(services, <AccountDetailScreen accountId="acc-car" activity={null} />);
  expect(await screen.findByTestId('asset-sold')).toHaveTextContent(
    /Sold 14 Oct for MXN 300,000.00.*into BBVA Débito · −12,540.00 difference · archived/,
  );
  expect(screen.queryByTestId('asset-revalue')).toBeNull();
  // Since purchase still compares the value before the sale.
  expect(screen.getByTestId('asset-since')).toHaveTextContent(/−22 %/);
});

/** Juan owes 20,000 at 10 % a year, lent from BBVA today. */
async function withLoanToJuan() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.createLending({
    id: 'acc-juan',
    entryId: 'tx-lent',
    name: 'Préstamo Juan',
    currency: MXN,
    amount: mxn(20000),
    borrower: 'Juan',
    annualRate: '0.1',
    expectedRepaymentOn: localDate('2027-06-30'),
    lentFromAccountId: ACCOUNTS.bbva,
    color: 'purple',
  });
  return services;
}

test('Flow 5 B · Money lent: borrower, rate, Lent from BBVA; BBVA pays it today', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const user = await show(services, <NewAccountSheet />);
  await user.press(screen.getByTestId('new-asset'));
  await user.press(screen.getByTestId('asset-kind-lending'));
  expect(screen.queryByTestId('asset-price')).toBeNull();
  await user.type(screen.getByTestId('asset-name'), 'Préstamo Juan');
  await user.type(screen.getByTestId('lending-borrower'), 'Juan');
  await user.type(screen.getByTestId('asset-value-input'), '20000');
  await user.type(screen.getByTestId('lending-rate'), '10');
  expect(await screen.findByTestId('lending-from')).toHaveTextContent(/Lent from.*BBVA Débito/);
  await user.press(screen.getByTestId('asset-add'));
  expect(mockRouter.back).toHaveBeenCalled();
  const juan = (await services.accounts.listAccounts()).find((a) => a.name === 'Préstamo Juan')!;
  expect(juan.assetTerms?.lending).toEqual({
    borrower: 'Juan',
    annualRate: '0.1',
    expectedRepaymentOn: null,
  });
  const bbva = (await services.ledger.accountBalances().get()).find(
    (b) => b.account.id === ACCOUNTS.bbva,
  );
  expect(bbva?.balance).toEqual(mxn(-20000));
});

test('Flow 5 G · Money lent: Lent to Juan · 10 % yearly, still owed, Repayment · Lend more', async () => {
  const services = await withLoanToJuan();
  await show(services, <AccountDetailScreen accountId="acc-juan" activity={null} />);
  expect(await screen.findByText('Lent to Juan · 10 % yearly')).toBeOnTheScreen();
  expect(screen.getByText('Still owed to you')).toBeOnTheScreen();
  expect(screen.getByText('Expected back by 30 Jun 2027')).toBeOnTheScreen();
  expect(screen.getByTestId('lending-totals')).toHaveTextContent('Lent 20,000.00 · repaid 0.00');
  expect(screen.getByTestId('lending-repayment')).toBeOnTheScreen();
  expect(screen.getByTestId('lending-more')).toBeOnTheScreen();
  expect(screen.queryByTestId('asset-revalue')).toBeNull();
});

test('Record repayment: 5,200 with 200 interest previews owed 15,000 and income; Undo', async () => {
  const services = await withLoanToJuan();
  const user = await show(services, <RepaymentSheet />, { id: 'acc-juan' });
  await user.type(await screen.findByTestId('repayment-amount'), '5200');
  await user.type(screen.getByTestId('repayment-interest'), '200');
  expect(screen.getByTestId('repayment-category')).toHaveTextContent(/Interest earned/);
  expect(screen.getByTestId('repayment-preview')).toHaveTextContent(
    /Owed 20,000.00 → 15,000.00.*200.00 interest is income in Interest earned/,
  );
  await user.press(screen.getByTestId('repayment-confirm'));
  expect(await screen.findByText('Repayment recorded')).toBeOnTheScreen();
  expect((await services.ledger.asset('acc-juan').get())?.value).toEqual(mxn(15000));
  expect((await services.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(200));
  await user.press(screen.getByText('Undo'));
  expect((await services.ledger.asset('acc-juan').get())?.value).toEqual(mxn(20000));
});

test('Record repayment: never more than owed; all of it shows Repaid with Archive', async () => {
  const services = await withLoanToJuan();
  const user = await show(services, <RepaymentSheet />, { id: 'acc-juan' });
  await user.type(await screen.findByTestId('repayment-amount'), '20001');
  expect(screen.getByText('More than the 20,000.00 still owed.')).toBeOnTheScreen();
  expect(screen.getByTestId('repayment-confirm')).toBeDisabled();
  await user.clear(screen.getByTestId('repayment-amount'));
  await user.type(screen.getByTestId('repayment-amount'), '20000');
  await user.press(screen.getByTestId('repayment-confirm'));
  expect(await screen.findByText('Juan repaid everything')).toBeOnTheScreen();
});

test('a fully repaid loan shows Repaid ✓ and Archive instead of its actions', async () => {
  const services = await withLoanToJuan();
  await services.recordRepayment({
    id: 'tx-repay',
    accountId: 'acc-juan',
    intoAccountId: ACCOUNTS.bbva,
    amount: mxn(20000),
    interest: mxn(0),
    interestCategoryId: null,
    occurredOn: TODAY,
  });
  await show(services, <AccountDetailScreen accountId="acc-juan" activity={null} />);
  expect(await screen.findByTestId('lending-repaid')).toHaveTextContent(/Juan repaid everything/);
  expect(screen.getByTestId('lending-archive')).toBeOnTheScreen();
  expect(screen.queryByTestId('lending-repayment')).toBeNull();
});

test('Lend more: 5,000 from BBVA previews owed 25,000', async () => {
  const services = await withLoanToJuan();
  const user = await show(services, <LendMoreSheet />, { id: 'acc-juan' });
  await user.type(await screen.findByTestId('lend-more-amount'), '5000');
  expect(screen.getByTestId('lend-more-preview')).toHaveTextContent('Owed 20,000.00 → 25,000.00');
  await user.press(screen.getByTestId('lend-more-confirm'));
  expect(await screen.findByText('Money lent')).toBeOnTheScreen();
  expect((await services.ledger.asset('acc-juan').get())?.value).toEqual(mxn(25000));
});

test('Flow 5 H · Edit asset: name, kind and price change; no value field', async () => {
  const services = await withCar();
  const user = await show(services, <EditAccountSheet />, { id: 'acc-car' });
  expect(await screen.findByText('Edit Mazda CX-5')).toBeOnTheScreen();
  expect(screen.queryByTestId('asset-value-input')).toBeNull();
  expect(screen.queryByTestId('asset-kind-lending')).toBeNull();
  expect(screen.getByText('To change its value, use Revalue.')).toBeOnTheScreen();
  expect(screen.getByTestId('asset-price')).toHaveDisplayValue('400000.00');
  await user.clear(screen.getByTestId('asset-name'));
  await user.type(screen.getByTestId('asset-name'), 'Mazda 2021');
  await user.press(screen.getByTestId('asset-kind-other'));
  await user.clear(screen.getByTestId('asset-price'));
  await user.type(screen.getByTestId('asset-price'), '380000');
  await user.press(screen.getByTestId('asset-save'));
  expect(await screen.findByText('Account saved')).toBeOnTheScreen();
  const view = await services.ledger.asset('acc-car').get();
  expect(view?.account).toMatchObject({ name: 'Mazda 2021', icon: 'gem' });
  expect(view?.account.assetTerms).toMatchObject({ kind: 'other', purchasePrice: mxn(380000) });
  expect(view?.value).toEqual(mxn(312540));
});

test('Flow 5 H · Edit money lent: borrower and rate; it stays money lent; no Lent from', async () => {
  const services = await withLoanToJuan();
  const user = await show(services, <EditAccountSheet />, { id: 'acc-juan' });
  expect(await screen.findByTestId('lending-borrower')).toHaveDisplayValue('Juan');
  expect(screen.getByTestId('lending-rate')).toHaveDisplayValue('10');
  expect(screen.queryByTestId('asset-kind')).toBeNull();
  expect(screen.queryByTestId('lending-from')).toBeNull();
  // Lent from BBVA: that entry locks the currency.
  expect(screen.queryByTestId('asset-currency')).toBeNull();
  expect(screen.getByLabelText('MXN. Locked: this account already has entries.')).toBeOnTheScreen();
  await user.clear(screen.getByTestId('lending-borrower'));
  await user.type(screen.getByTestId('lending-borrower'), 'Juan Pérez');
  await user.clear(screen.getByTestId('lending-rate'));
  await user.type(screen.getByTestId('lending-rate'), '12');
  await user.press(screen.getByTestId('asset-save'));
  expect(await screen.findByText('Account saved')).toBeOnTheScreen();
  const view = await services.ledger.asset('acc-juan').get();
  expect(view?.account.assetTerms?.lending).toEqual({
    borrower: 'Juan Pérez',
    annualRate: '0.12',
    expectedRepaymentOn: localDate('2027-06-30'),
  });
  expect(view?.value).toEqual(mxn(20000));
});
