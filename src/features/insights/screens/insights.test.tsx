import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { useHideAmounts } from '@/shared/hide-amounts';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn, usd } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AllCategoriesScreen } from './all-categories-screen';
import { CategoryDetailScreen } from './category-detail-screen';
import { useInsightsStore } from '../state/insights-store';
import { InsightsScreen } from './insights-screen';
import { MonthsSheet } from './months-sheet';
import { PeriodScreen } from './period-screen';
import { SetAsideSheet } from './set-aside-sheet';
import { UpcomingScreen } from './upcoming-screen';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Stack: { Screen: () => null },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-14');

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

/** Sep: −400 food. Oct: +2,000 salary, −250 food; Rent 1,800 scheduled on the 20th. */
async function withMonths() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const expense = (day: string, amount: number, description = '') =>
    services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(amount),
      day: localDate(day),
      description,
    });
  await expense('2026-09-10', 400);
  await services.recordEntry({
    kind: 'income',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.salary,
    amount: mxn(2000),
    day: localDate('2026-10-02'),
    description: '',
  });
  await expense('2026-10-05', 250);
  await expense('2026-10-20', 1800, 'Rent');
  return services;
}

beforeEach(() => {
  jest.clearAllMocks();
  useInsightsStore.setState({ month: null, currency: null });
  useHideAmounts.setState({ hidden: false, revealed: false });
});

test('Flow 8 A: this month, by category and upcoming; a row opens Confirm', async () => {
  const user = await show(await withMonths(), <InsightsScreen />);
  expect(await screen.findByTestId('insights-month')).toHaveTextContent(/October 2026/);
  expect(screen.getByTestId('insights-upcoming')).toHaveTextContent(/Rent/);
  expect(screen.getByTestId('insights-set-aside')).toHaveTextContent('Set aside 1,800.00');
  await user.press(screen.getByText('Rent'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/confirm',
    params: { id: expect.any(String) },
  });
  await user.press(screen.getByTestId('insights-set-aside'));
  expect(mockRouter.push).toHaveBeenCalledWith('/set-aside');
});

test('Flow 8 B: a past month in full, no Upcoming; never before the first month; This month', async () => {
  const user = await show(await withMonths(), <InsightsScreen />);
  await screen.findByTestId('insights-upcoming');
  expect(screen.getByTestId('insights-next')).toBeDisabled();
  await user.press(screen.getByTestId('insights-prev'));
  expect(await screen.findByText(/September 2026/)).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByTestId('insights-upcoming')).toBeNull());
  expect(screen.getByTestId('insights-prev')).toBeDisabled();
  await user.press(screen.getByTestId('insights-back-to-current'));
  expect(await screen.findByTestId('insights-upcoming')).toBeOnTheScreen();
  expect(screen.queryByTestId('insights-back-to-current')).toBeNull();
});

test('Flow 8 D · Set aside: outgoing against liquid now; short by the difference', async () => {
  await show(await withMonths(), <SetAsideSheet />);
  expect(await screen.findByTestId('set-aside-total')).toHaveTextContent(/1,800\.00/);
  // Liquid 2,000 − 400 − 250 = 1,350; 1,350 − 1,800 = −450.
  expect(screen.getByTestId('set-aside-after')).toHaveTextContent(/−450\.00/);
  expect(screen.getByTestId('set-aside-short')).toHaveTextContent(/Short by 450\.00/);
});

test('Flow 8 C · Category detail: vs last month, 6-month bars, subcategories, entries', async () => {
  const services = await withMonths();
  const tacos = await services.createCategory({
    name: 'Tacos',
    type: 'expense',
    parentId: CATEGORIES.food,
    icon: 'utensils',
    color: 'orange',
  });
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: tacos.id,
    amount: mxn(120),
    day: localDate('2026-10-06'),
    description: '',
  });
  const renderEntries = jest.fn(() => null);
  const user = await show(
    services,
    <CategoryDetailScreen
      categoryId={CATEGORIES.food}
      month="2026-10-01"
      renderEntries={renderEntries}
    />,
  );
  expect(await screen.findByTestId('category-insight-total')).toHaveTextContent(/370\.00/);
  expect(screen.getByText(/▼ 7\.5 % vs 400 last month/)).toBeOnTheScreen();
  expect(screen.getByText('Food (other)')).toBeOnTheScreen();
  expect(screen.getByTestId(`category-insight-sub-${tacos.id}`)).toBeOnTheScreen();
  expect(renderEntries).toHaveBeenLastCalledWith({ from: '2026-10-01', to: '2026-10-14' }, [
    CATEGORIES.food,
    tacos.id,
  ]);
  // September's bar switches the month.
  await user.press(screen.getByTestId('category-insight-bars-0'));
  await waitFor(() =>
    expect(screen.getByTestId('category-insight-total')).toHaveTextContent(/400\.00/),
  );
  expect(screen.getByText('— first month')).toBeOnTheScreen();
});

test('Flow 8 C · tile drill-down: the total and its kinds', async () => {
  const services = await withMonths();
  const renderEntries = jest.fn(() => null);
  await show(
    services,
    <PeriodScreen month="2026-10-01" kind="expense" renderEntries={renderEntries} />,
  );
  expect(await screen.findByTestId('insights-period-total')).toHaveTextContent(/250\.00/);
  expect(renderEntries).toHaveBeenLastCalledWith({ from: '2026-10-01', to: '2026-10-14' }, [
    'expense',
  ]);
});

test('Flow 8 C · All categories: a row opens its detail', async () => {
  const services = await withMonths();
  const user = await show(services, <AllCategoriesScreen month="2026-10-01" type="income" />);
  await user.press(await screen.findByTestId(`all-categories-${CATEGORIES.salary}`));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/insights/category',
    params: { id: CATEGORIES.salary, month: '2026-10-01' },
  });
});

test('Flow 8 D · See all by week; a loan row reads its payment number', async () => {
  const services = await withMonths();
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
    nextPaymentOn: localDate('2026-10-15'),
    payFromAccountId: ACCOUNTS.bbva,
    color: 'pink',
  });
  await show(services, <UpcomingScreen />);
  expect(await screen.findByText('Week of 12 Oct')).toBeOnTheScreen();
  expect(screen.getByText('Week of 19 Oct')).toBeOnTheScreen();
  expect(screen.getByText('payment 25 of 60')).toBeOnTheScreen();
});

test('Flow 8 E · Original: totals per currency, unconverted; the choice is remembered', async () => {
  const services = await withMonths();
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.wiseUsd,
    categoryId: CATEGORIES.food,
    amount: usd(12),
    day: localDate('2026-10-06'),
    description: 'Coffee',
  });
  const user = await show(services, <InsightsScreen />);
  await user.press(await screen.findByText('Original'));
  expect(await services.settings.getSetting('insightsCurrency')).toBe('original');
  expect(await screen.findByTestId('insights-net-worth-original')).toHaveTextContent(
    /1,350\.00MXN−12\.00USD/,
  );
  expect(screen.getByTestId('insights-expenses')).toHaveTextContent(/−250\.00/);
  await user.press(screen.getAllByTestId('insights-currency-USD')[0]!);
  expect(screen.getByTestId('insights-expenses')).toHaveTextContent(/−12\.00/);
});

test('Flow 8 B · month sheet: months from the first entry; picking one shows it', async () => {
  const user = await show(await withMonths(), <MonthsSheet />);
  expect(await screen.findByText('October 2026')).toBeOnTheScreen();
  expect(screen.getByText('September 2026')).toBeOnTheScreen();
  expect(screen.queryByText('August 2026')).toBeNull();
  await user.press(screen.getByTestId('insights-month-2026-09-01'));
  expect(useInsightsStore.getState().month).toBe('2026-09-01');
  expect(mockRouter.back).toHaveBeenCalled();
});
