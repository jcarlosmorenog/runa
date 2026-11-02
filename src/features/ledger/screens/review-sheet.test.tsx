import {
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { ReviewSheet } from './review-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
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

/** Weekly cleaning from 23 Sep, not opened since: 30 Sep and 7 Oct overdue, 14 Oct due. */
async function backlog({ amountVaries = false } = {}) {
  const calendar = new FakeCalendar(localDate('2026-09-23'));
  const services = await createTestServices({ calendar });
  await services.recordSeries({
    change: {
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(500),
    },
    description: 'Cleaning',
    day: localDate('2026-09-23'),
    repeat: { recurrence: { frequency: 'weekly' }, end: { kind: 'never' }, amountVaries },
  });
  calendar.setToday(TODAY);
  return services;
}

async function show(services: Services) {
  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <ReviewSheet />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  return userEvent.setup();
}

beforeEach(() => jest.clearAllMocks());

test('Flow 4 A: overdue grouped by series, today with ✓; all handled closes the sheet', async () => {
  const services = await backlog();
  const user = await show(services);
  const [sep30, oct7, oct14] = await services.ledger.dueEntries(TODAY).get();

  expect(await screen.findByText('Overdue')).toBeOnTheScreen();
  expect(screen.getByText('Cleaning · 2 due')).toBeOnTheScreen();
  const today = screen.getByTestId(`review-${oct14!.seq}`);
  expect(within(today).getByText('Due today')).toBeOnTheScreen();

  await user.press(screen.getByTestId(`review-group-${sep30!.seq}`));
  expect(screen.getByTestId(`review-${oct7!.seq}`)).toHaveTextContent(/Overdue · 7 days, 7 Oct/);

  await user.press(screen.getByTestId(`review-confirm-${oct14!.seq}`));
  expect(await screen.findByText('Cleaning confirmed')).toBeOnTheScreen();

  await user.press(screen.getByText('Confirm all 2'));
  expect(await screen.findByText('2 confirmed')).toBeOnTheScreen();
  expect(await screen.findByText("You're all caught up.")).toBeOnTheScreen();
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled(), { timeout: 2000 });
  // Each one kept its own day.
  expect((await services.ledger.dayEntries(localDate('2026-09-30')).get())[0]!.status).toBe(
    'cleared',
  );
});

test('a varying amount shows Review instead of ✓; skip from the Actions rotor', async () => {
  const services = await backlog({ amountVaries: true });
  const user = await show(services);
  const due = await services.ledger.dueEntries(TODAY).get();
  const oct14 = due.at(-1)!;

  expect(await screen.findByTestId(`review-open-${oct14.seq}`)).toHaveTextContent('Review');
  expect(screen.queryByText('Confirm all 2')).toBeNull();
  await user.press(screen.getByTestId(`review-open-${oct14.seq}`));
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: '/confirm',
    params: { id: oct14.id },
  });

  fireEvent(screen.getByTestId(`review-${oct14.seq}`), 'accessibilityAction', {
    nativeEvent: { actionName: 'skip' },
  });
  expect(await screen.findByText('Skipped · next on 21 Oct')).toBeOnTheScreen();
});
