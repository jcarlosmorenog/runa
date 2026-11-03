import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { PeriodEntries } from './period-entries';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const FROM = localDate('2026-10-01');
const TO = localDate('2026-10-31');

function show(services: Services, ui: ReactElement) {
  return render(
    <GestureHandlerRootView>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 430, height: 932 },
          insets: { top: 54, left: 0, right: 0, bottom: 34 },
        }}
      >
        <ServicesProvider services={services}>
          <ToastProvider>{ui}</ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
}

async function withEntries() {
  const services = await createTestServices({
    calendar: new FakeCalendar(localDate('2026-10-14')),
  });
  const record = (
    kind: 'expense' | 'income',
    categoryId: string,
    description: string,
    day: string,
  ) =>
    services.recordEntry({
      kind,
      accountId: ACCOUNTS.bbva,
      categoryId,
      amount: mxn(100),
      day: localDate(day),
      description,
    });
  await record('expense', CATEGORIES.food, 'Tacos', '2026-10-05');
  await record('income', CATEGORIES.salary, 'Payroll', '2026-10-06');
  await record('expense', CATEGORIES.food, 'Rent', '2026-10-20'); // scheduled: not listed
  await record('expense', CATEGORIES.food, 'Old', '2026-09-30');
  return services;
}

test("Flow 8 C: a category's posted entries in the period", async () => {
  await show(
    await withEntries(),
    <PeriodEntries from={FROM} to={TO} categoryIds={[CATEGORIES.food]} />,
  );
  expect(await screen.findByText('Tacos')).toBeOnTheScreen();
  expect(screen.queryByText('Payroll')).toBeNull();
  expect(screen.queryByText('Rent')).toBeNull();
  expect(screen.queryByText('Old')).toBeNull();
});

test("Flow 8 C: a tile's kinds grouped by category; nothing reads empty", async () => {
  const services = await withEntries();
  await show(
    services,
    <PeriodEntries from={FROM} to={TO} kinds={['income', 'expense']} groupBy="category" />,
  );
  expect(await screen.findByText('Food')).toBeOnTheScreen();
  expect(screen.getByText('Salary')).toBeOnTheScreen();
  screen.unmount();
  await show(services, <PeriodEntries from={TO} to={TO} />);
  expect(await screen.findByText('No entries in this period.')).toBeOnTheScreen();
});
