import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn, usd } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { AddRateSheet } from './add-rate-sheet';
import { ExchangeRatesScreen } from './exchange-rates-screen';
import { SettingsScreen } from './settings-screen';

const mockRouter = { back: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  // Devices (Settings → Account) loads on focus; these tests aren't signed in.
  useFocusEffect: () => {},
}));
// SwiftUI pickers need the native runtime.
jest.mock('@expo/ui/swift-ui', () => ({ Host: () => null, DatePicker: () => null }));
jest.mock('@expo/ui/swift-ui/modifiers', () => new Proxy({}, { get: () => () => ({}) }));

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

beforeEach(() => jest.clearAllMocks());

test('Flow 9 C: Banxico today, recent days with a manual override, the manual list', async () => {
  const services = await createTestServices({
    calendar: new FakeCalendar(TODAY),
    rates: [
      { date: '2026-10-14', base: 'USD', quote: 'MXN', rate: '18.55' },
      { date: '2026-10-13', base: 'USD', quote: 'MXN', rate: '18.38' },
    ],
  });
  await services.addManualRate({
    date: localDate('2026-10-13'),
    base: usd(0).currency,
    quote: mxn(0).currency,
    rate: '18.40',
  });
  const user = await show(services, <ExchangeRatesScreen />);

  expect(await screen.findByTestId('rates-source')).toHaveTextContent(
    /Banxico · FIX.*Updated today/,
  );
  expect(screen.getByTestId('rates-banxico')).toHaveTextContent('18.55');
  expect(screen.getByTestId('rate-2026-10-13')).toHaveTextContent(
    /13 Oct 2026.*18\.38.*Manual.*18\.40/,
  );
  expect(
    screen.getByLabelText('13 Oct 2026, Banxico 18.38, replaced by manual 18.40'),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('manual-rate-2026-10-13')).toHaveTextContent(/USD\/MXN.*18\.40/);

  await user.press(screen.getByTestId('rates-add'));
  expect(mockRouter.push).toHaveBeenCalledWith('/rate/new');
});

test('Offline since the weekend: the last rate and when it updates; none yet', async () => {
  const stale = await createTestServices({
    calendar: new FakeCalendar(TODAY),
    rates: [{ date: '2026-10-09', base: 'USD', quote: 'MXN', rate: '18.47' }],
  });
  await show(stale, <ExchangeRatesScreen />);
  expect(await screen.findByTestId('rates-source')).toHaveTextContent(
    /Last rate 9 Oct 2026 · updates when you’re back online/,
  );
});

test('S8 + Add rate: 18.40 for today converts the USD salary; delete with Undo', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.recordEntry({
    kind: 'income',
    accountId: ACCOUNTS.wiseUsd,
    categoryId: CATEGORIES.salary,
    amount: usd(3500),
    description: '',
    day: TODAY,
  });
  expect(await services.ledger.monthToDate(TODAY).get()).toMatchObject({ approximate: true });

  const user = await show(services, <AddRateSheet />);
  expect(screen.getByTestId('rate-note')).toHaveTextContent(
    'Used for 14 Oct 2026 in conversions. Exchanges you entered keep their own rate.',
  );
  await user.type(screen.getByTestId('rate-value'), '18.40');
  await user.press(screen.getByTestId('rate-save'));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText('Rate added')).toBeOnTheScreen();
  expect(await services.ledger.monthToDate(TODAY).get()).toMatchObject({
    income: mxn(64400),
    approximate: false,
  });
});

test('a manual rate deleted from the list comes back with Undo; Settings counts them', async () => {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  await services.addManualRate({
    date: TODAY,
    base: usd(0).currency,
    quote: mxn(0).currency,
    rate: '18.40',
  });
  const user = await show(
    services,
    <>
      <SettingsScreen />
      <ExchangeRatesScreen />
    </>,
  );
  expect(await screen.findByTestId('settings-rates')).toHaveTextContent(/Banxico · 1 manual/);
  const row = await screen.findByTestId('manual-rate-2026-10-14');
  await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
  expect(await screen.findByText('Manual rate deleted')).toBeOnTheScreen();
  expect(await services.ledger.rates().get()).toHaveLength(0);
  await user.press(screen.getByText('Undo'));
  expect(await services.ledger.rates().get()).toHaveLength(1);
});
