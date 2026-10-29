import { act, render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TOAST_DURATION_MS, type ToastOptions, ToastProvider, useToast } from './toast';

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

function Trigger({ options }: { options: ToastOptions }) {
  const toast = useToast();
  return (
    <Pressable accessibilityRole="button" onPress={() => toast.show(options)}>
      <Text>Show</Text>
    </Pressable>
  );
}

async function renderWithToast(options: ToastOptions) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ToastProvider>
        <Trigger options={options} />
      </ToastProvider>
    </SafeAreaProvider>,
  );
}

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('shows, announces and hides after 5 s', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithToast({ message: 'Expense added' });

    await user.press(screen.getByText('Show'));
    expect(screen.getByRole('alert')).toHaveTextContent('Expense added');
    expect(announce).toHaveBeenCalledWith('Expense added');

    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS));
    expect(screen.queryByText('Expense added')).not.toBeOnTheScreen();
  });

  test('the action runs once and closes the toast', async () => {
    const undo = jest.fn();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithToast({ message: 'Expense added', action: { label: 'Undo', onPress: undo } });

    await user.press(screen.getByText('Show'));
    await user.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Expense added')).not.toBeOnTheScreen();
  });

  test('useToast needs the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Trigger options={{ message: 'x' }} />)).rejects.toThrow(
      'useToast must be used inside <ToastProvider>',
    );
  });
});
