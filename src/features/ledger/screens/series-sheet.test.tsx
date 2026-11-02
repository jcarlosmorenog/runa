import { act, render, screen, userEvent, within } from '@testing-library/react-native';
import { ActionSheetIOS } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { RecurringScreen } from './recurring-screen';
import { SeriesSheet } from './series-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const TODAY = localDate('2026-10-20');

/** Rent ×12 from 15 Sep (posted); October's skipped; Gym weekly, ended. Today is 20 Oct. */
async function withSeries() {
  const calendar = new FakeCalendar(localDate('2026-09-15'));
  const services = await createTestServices({ calendar });
  const rent = await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(18000),
    },
    description: 'Rent',
    day: localDate('2026-09-15'),
    repeat: {
      recurrence: { frequency: 'monthly' },
      end: { kind: 'after', times: 12 },
      amountVaries: false,
    },
  });
  const gym = await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(400),
    },
    description: 'Gym',
    day: localDate('2026-09-15'),
    repeat: {
      recurrence: { frequency: 'weekly' },
      end: { kind: 'after', times: 1 },
      amountVaries: true,
    },
  });
  calendar.setToday(TODAY);
  const [, oct] = (await services.ledger.series(rent.schedule.id).get())!.entries;
  await services.skipOccurrence(oct!.id);
  return { services, rentId: rent.schedule.id, gymId: gym.schedule.id };
}

async function show(services: Services, screenEl: React.ReactElement) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services}>
        <ToastProvider>{screenEl}</ToastProvider>
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
});

test('Recurring list: active with next date and what is left; ended folded away', async () => {
  const { services, rentId, gymId } = await withSeries();
  const user = await show(services, <RecurringScreen />);

  const rent = await screen.findByTestId(`series-${rentId}`);
  expect(rent).toHaveTextContent(/Monthly · next 15 Nov/);
  expect(rent).toHaveTextContent(/10 left/);
  expect(screen.queryByTestId(`series-${gymId}`)).toBeNull();

  await user.press(screen.getByText('Ended (1)'));
  expect(screen.getByTestId(`series-${gymId}`)).toHaveTextContent(/Weekly · ended/);
  expect(within(screen.getByTestId(`series-${gymId}`)).getByText('≈')).toBeOnTheScreen();

  await user.press(rent);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/series/[id]',
    params: { id: rentId },
  });
});

test('Series detail: standing, next, history; End series with Undo; Delete keeps confirmed', async () => {
  const { services, rentId } = await withSeries();
  mockParams = { id: rentId };
  const user = await show(services, <SeriesSheet />);

  expect(await screen.findByTestId('series-standing')).toHaveTextContent(
    'Monthly on the 15th · 10 of 12 left',
  );
  expect(screen.getByTestId('series-next')).toHaveTextContent(/15 Nov 2026/);
  expect(screen.getByText('Skipped')).toBeOnTheScreen();
  expect(screen.getByText('Confirmed')).toBeOnTheScreen();

  await user.press(screen.getByTestId('series-edit'));
  expect(mockRouter.replace).toHaveBeenCalledWith(
    expect.objectContaining({
      pathname: '/entry/[id]',
      params: expect.objectContaining({ mode: 'series' }),
    }),
  );

  await user.press(screen.getByTestId('series-end'));
  const [, end] = (ActionSheetIOS.showActionSheetWithOptions as jest.Mock).mock.calls.at(-1)!;
  await act(() => end(0));
  expect(await screen.findByText('Series ended')).toBeOnTheScreen();
  expect(screen.getByTestId('series-standing')).toHaveTextContent('Monthly on the 15th · ended');

  await user.press(screen.getByTestId('series-delete'));
  const [options, remove] = (ActionSheetIOS.showActionSheetWithOptions as jest.Mock).mock.calls.at(
    -1,
  )!;
  expect(options.message).toBe('Confirmed ones stay in your ledger.');
  await act(() => remove(0));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await services.ledger.series(rentId).get()).toBeNull();
  expect(await services.ledger.dayEntries(localDate('2026-09-15')).get()).toHaveLength(2);
});
