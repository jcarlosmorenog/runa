import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { useHideAmounts } from '@/shared/hide-amounts';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { FakeNotifier } from '@/testing/fakes/fake-notifier';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { RemindersSync } from '../components/reminders-sync';
import { NotificationsScreen } from './notifications-screen';

const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));
// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
// The fake clock says 5 Oct 18:00 UTC; tomorrow's 9:00 is ahead of it.
const TODAY = localDate('2026-10-05');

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

async function withRent(notifier = new FakeNotifier()) {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY), notifier });
  // A future day is saved as scheduled (R4).
  await services.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(18000),
    day: localDate('2026-10-06'),
    description: 'Rent',
  });
  return services;
}

beforeEach(() => {
  jest.clearAllMocks();
  useHideAmounts.setState({ hidden: false, revealed: false });
});

test('Flow 9 F: a scheduled entry is reminded on its day at 9:00, with its amount', async () => {
  const notifier = new FakeNotifier();
  const services = await withRent(notifier);
  await show(services, <RemindersSync />);
  await waitFor(() => expect(notifier.scheduled).toHaveLength(1));
  expect(notifier.scheduled[0]).toMatchObject({
    title: 'Runa',
    body: 'Rent · MXN 18,000.00 is due today. Tap to confirm.',
    url: '/review',
    at: Date.parse('2026-10-06T09:00:00Z'),
  });
  notifier.open('/review');
  expect(mockRouter.push).toHaveBeenCalledWith('/review');
});

test('Hide amounts drops the amount; no permission schedules nothing', async () => {
  const notifier = new FakeNotifier();
  const services = await withRent(notifier);
  await services.hideAmounts();
  expect(
    await services.scheduleReminders((r) => ({ title: 'Runa', body: r.amount ? 'x' : 'hidden' })),
  ).toBe(1);
  expect(notifier.scheduled[0]?.body).toBe('hidden');
  notifier.status = 'denied';
  expect(await services.scheduleReminders(() => ({ title: '', body: '' }))).toBe(0);
  expect(notifier.scheduled).toEqual([]);
});

test('the screen: time, card days before, on the due day; changes are saved', async () => {
  const services = await withRent();
  const user = await show(services, <NotificationsScreen />);
  expect(await screen.findByTestId('notifications-example')).toHaveTextContent(
    'BBVA Oro · MXN 9,320.00 due in 3 days.',
  );
  await user.press(screen.getByTestId('notifications-days-5'));
  fireEvent(screen.getByTestId('notifications-due-day'), 'valueChange', false);
  await waitFor(async () =>
    expect(await services.settings.getSetting('reminders')).toMatchObject({
      card: { enabled: true, daysBefore: 5, onDueDay: false },
    }),
  );
  expect(screen.getByTestId('notifications-example')).toHaveTextContent(/due in 5 days\./);
});

test('iOS said no: a banner with Open iOS Settings; the switches are off-limits', async () => {
  const denied = await withRent(new FakeNotifier('denied'));
  await show(denied, <NotificationsScreen />);
  expect(await screen.findByText('Notifications are off for Runa')).toBeOnTheScreen();
  expect(screen.getByTestId('notifications-due')).toBeDisabled();
  screen.unmount();
});

test('undetermined: Allow notifications asks iOS once', async () => {
  const notifier = new FakeNotifier('undetermined');
  const services = await withRent(notifier);
  const user = await show(services, <NotificationsScreen />);
  await user.press(await screen.findByTestId('notifications-allow'));
  expect(notifier.requests).toBe(1);
  await waitFor(() => expect(screen.queryByTestId('notifications-allow')).toBeNull());
});
