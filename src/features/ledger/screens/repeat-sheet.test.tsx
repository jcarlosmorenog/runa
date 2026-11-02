import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { createTestServices } from '@/testing/test-services';

import { useLedgerStore } from '../state/ledger-store';
import { RepeatSheet } from './repeat-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn() };
let mockStart = '2026-10-14';
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => ({ start: mockStart }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};
const initialStore = useLedgerStore.getState();

async function show(services?: Services) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ServicesProvider services={services ?? (await createTestServices())}>
        <RepeatSheet />
      </ServicesProvider>
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  useLedgerStore.setState(initialStore, true);
  mockRouter.back.mockClear();
  mockStart = '2026-10-14';
});

describe('Repeat sheet (Flow 4 D)', () => {
  test('monthly, 12 times: preview from today, Done hands it to quick add', async () => {
    const user = await show();
    await user.press(screen.getByTestId('repeat-monthly'));
    expect(screen.getByText('On the 14th')).toBeOnTheScreen();
    expect(screen.getByText('Next: 14 Nov · 14 Dec · 14 Jan…')).toBeOnTheScreen();
    expect(
      screen.getByText('Starts today, so it is added now and the rest are scheduled.'),
    ).toBeOnTheScreen();

    await user.press(screen.getByTestId('ends-after'));
    expect(
      screen.getByText('Monthly on the 14th · 12 times · last on 14 Sep 2027'),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId('ends-times-minus'));
    await user.press(screen.getByTestId('repeat-done'));

    expect(useLedgerStore.getState().repeat).toEqual({
      recurrence: { frequency: 'monthly' },
      end: { kind: 'after', times: 11 },
      amountVaries: false,
    });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('the 31st clamps in short months; a future start schedules them all', async () => {
    mockStart = '2026-10-31';
    const user = await show();
    await user.press(screen.getByTestId('repeat-monthly'));
    expect(screen.getByText('First: 31 Oct · 30 Nov · 31 Dec · 31 Jan…')).toBeOnTheScreen();
    expect(screen.getByText('In shorter months it falls on the last day.')).toBeOnTheScreen();
    expect(
      screen.getByText('Future start, so all are scheduled — none added today.'),
    ).toBeOnTheScreen();
  });

  test('custom every 2 weeks with a varying amount', async () => {
    const user = await show();
    await user.press(screen.getByTestId('repeat-custom'));
    await user.press(screen.getByTestId('repeat-unit-weeks'));
    await act(() => fireEvent(screen.getByTestId('repeat-varies'), 'valueChange', true));
    expect(screen.getByText('Every 2 weeks · no end · amount on confirm')).toBeOnTheScreen();
    await user.press(screen.getByTestId('repeat-done'));
    expect(useLedgerStore.getState().repeat).toEqual({
      recurrence: { frequency: 'custom', every: 2, unit: 'weeks' },
      end: { kind: 'never' },
      amountVaries: true,
    });
  });

  test('Never clears the repeat', async () => {
    useLedgerStore.getState().setRepeat({
      recurrence: { frequency: 'weekly' },
      end: { kind: 'never' },
      amountVaries: false,
    });
    const user = await show();
    await user.press(screen.getByTestId('repeat-never'));
    expect(screen.queryByTestId('repeat-preview')).toBeNull();
    await user.press(screen.getByTestId('repeat-done'));
    expect(useLedgerStore.getState().repeat).toBeNull();
  });
});
