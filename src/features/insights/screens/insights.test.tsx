import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { useHideAmounts } from '@/shared/hide-amounts';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { InsightsScreen } from './insights-screen';
import { SetAsideSheet } from './set-aside-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-14');

async function show(services: Services, ui: ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{ui}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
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
