import { act, render, screen, userEvent } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ServicesProvider } from '@/di';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useBulkDraft } from '../state/bulk-store';
import { UncategorizedScreen } from './uncategorized-screen';

const mockRouter = { back: jest.fn(), push: jest.fn() };
// The native header toolbar is drawn inline so the test can press Select.
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => ({ type: 'expense' }),
  Stack: {
    Toolbar: Object.assign(({ children }: { children: ReactNode }) => <>{children}</>, {
      Button: ({ children, onPress }: { children: ReactNode; onPress: () => void }) => {
        // jest.mock factories can't use imports.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Pressable, Text } = require('react-native');
        return (
          <Pressable accessibilityRole="button" onPress={onPress}>
            <Text>{children}</Text>
          </Pressable>
        );
      },
    }),
  },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

test('Flow 7 F: select entries, Set category, Undo', async () => {
  const services = await createTestServices();
  const old = await services.createCategory({
    name: 'Old',
    type: 'expense',
    parentId: null,
    icon: 'tag',
    color: 'gray',
  });
  for (const description of ['Tacos', 'Uber']) {
    await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: old.id,
      amount: mxn(100),
      description,
      day: services.calendar.today(),
    });
  }
  await services.deleteCategory(old.id);

  await render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <ServicesProvider services={services}>
          <ToastProvider>
            <UncategorizedScreen />
          </ToastProvider>
        </ServicesProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Select' }));
  expect(screen.getByTestId('set-category')).toBeDisabled();

  await user.press(screen.getByTestId('entry-1'));
  await user.press(screen.getByTestId('entry-2'));
  await user.press(screen.getByRole('button', { name: 'Set category (2)' }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/pick-category',
    params: { draft: 'bulk' },
  });

  // What the category sheet does on a tap.
  await act(() =>
    useBulkDraft
      .getState()
      .setCategory({ id: CATEGORIES.food, name: 'Food', icon: 'utensils', color: 'orange' }),
  );
  expect(await screen.findByText('2 entries moved to Food')).toBeOnTheScreen();
  expect(await screen.findByText('Nothing uncategorized.')).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Undo' }));
  expect(await screen.findByTestId('entry-1')).toBeOnTheScreen();
});
