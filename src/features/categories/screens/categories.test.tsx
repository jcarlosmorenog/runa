import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import type { ReactElement } from 'react';
import { ActionSheetIOS } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { type Services, ServicesProvider } from '@/di';
import { useCreatedCategory } from '@/shared/created-category';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';
import { ToastProvider } from '@/ui';

import { useCategoriesTab, useCategoryForm } from '../state/category-form-store';
import { CategoriesScreen } from './categories-screen';
import { CategoryFormSheet } from './category-form-sheet';

const mockRouter = { back: jest.fn(), push: jest.fn(), dismiss: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
/** The form's latest focus callback; tests call it to bring a sheet back into view. */
let mockOnFocus: () => void = () => {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => {
    mockOnFocus = effect;
  },
  Stack: { Screen: () => null },
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 430, height: 932 },
  insets: { top: 54, left: 0, right: 0, bottom: 34 },
};

async function show(services: Services, ui: ReactElement, params: Record<string, string> = {}) {
  mockParams = params;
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

/** Runs the callback of the last action sheet with the option at `index`. */
const chooseInSheet = (index: number) =>
  act(() => {
    const [, choose] = (ActionSheetIOS.showActionSheetWithOptions as jest.Mock).mock.calls.at(-1)!;
    choose(index);
  });
const lastSheet = () =>
  (ActionSheetIOS.showActionSheetWithOptions as jest.Mock).mock.calls.at(-1)![0];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
  useCategoriesTab.setState({ tab: 'expense' });
});

describe('Categories list (Flow 7 A)', () => {
  test('tabs, built-in section with a lock, movements caption', async () => {
    const user = await show(await createTestServices(), <CategoriesScreen />);
    expect(await screen.findByTestId('category-row-Food')).toBeOnTheScreen();
    expect(screen.getByText('Built-in')).toBeOnTheScreen();
    expect(screen.getByTestId('category-row-Fees')).toBeOnTheScreen();

    await user.press(screen.getByRole('tab', { name: 'Movements' }));
    expect(await screen.findByTestId('category-row-Transfer')).toBeOnTheScreen();
    expect(screen.getByText(/Labels for moves between your accounts/)).toBeOnTheScreen();
  });

  test('Show hidden lists hidden ones with Unhide', async () => {
    const services = await createTestServices();
    await services.setCategoryHidden(CATEGORIES.food, true);
    const user = await show(services, <CategoriesScreen />);
    await user.press(await screen.findByRole('button', { name: 'Show hidden (1)' }));
    await user.press(screen.getByRole('button', { name: 'Unhide Food' }));
    expect(await screen.findByText('Food visible again')).toBeOnTheScreen();
    expect((await services.categories.getCategory(CATEGORIES.food))?.hidden).toBe(false);
  });

  test('VoiceOver Move up / Move down reorders (drag is the same use case)', async () => {
    const services = await createTestServices();
    await services.createCategory({
      name: 'Coffee',
      type: 'expense',
      parentId: null,
      icon: 'coffee',
      color: 'teal',
    });
    await show(services, <CategoriesScreen />);
    await fireEvent(await screen.findByTestId('category-row-Coffee'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveUp' },
    });
    const names = async () =>
      (await services.ledger.allCategories('expense').get())
        .filter((c) => !c.builtIn)
        .map((c) => c.name);
    expect(await names()).toEqual(['Coffee', 'Food']);
  });

  test('deleting a used category leaves an Uncategorized row; Undo brings it back', async () => {
    const services = await createTestServices();
    await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
      description: '',
      day: services.calendar.today(),
    });
    const user = await show(services, <CategoryFormSheet />, { id: CATEGORIES.food });
    await user.press(await screen.findByRole('button', { name: 'Delete category' }));
    expect(lastSheet()).toMatchObject({
      title: 'Delete “Food”?',
      message: 'Used in 1 entry.',
      options: ['Move entries to…', 'Delete and leave uncategorized', 'Hide instead', 'Cancel'],
    });
    await chooseInSheet(1); // leave uncategorized
    expect(await services.ledger.uncategorized('expense').get()).toHaveLength(1);
    await user.press(await screen.findByRole('button', { name: 'Undo' }));
    expect(await services.categories.getCategory(CATEGORIES.food)).not.toBeNull();
  });

  test('the Uncategorized row shows the count', async () => {
    const services = await createTestServices();
    await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
      description: '',
      day: services.calendar.today(),
    });
    await services.deleteCategory(CATEGORIES.food);
    await show(services, <CategoriesScreen />);
    expect(await screen.findByTestId('uncategorized-row')).toHaveTextContent(
      /Uncategorized1 entry/,
    );
  });
});

describe('Category form (Flow 7 B)', () => {
  test('Add subcategory: Create and Cancel both return to the Categories list', async () => {
    const services = await createTestServices();
    const user = await show(services, <CategoryFormSheet />, {
      type: 'expense',
      parentId: CATEGORIES.food,
      from: 'parent',
    });
    await user.type(await screen.findByLabelText('Name'), 'Snacks');
    await user.press(screen.getByRole('button', { name: 'Create category' }));
    expect(await services.categories.findCategoryByName('Snacks')).toMatchObject({
      parentId: CATEGORIES.food,
    });
    expect(mockRouter.dismiss).toHaveBeenCalledWith(2);
    expect(mockRouter.back).not.toHaveBeenCalled();

    jest.clearAllMocks();
    await user.press(screen.getByTestId('category-cancel'));
    expect(mockRouter.dismiss).toHaveBeenCalledWith(2);
  });

  test('Edit reloads its category when it comes back after a subcategory form', async () => {
    await show(await createTestServices(), <CategoryFormSheet />, { id: CATEGORIES.food });
    expect(await screen.findByDisplayValue('Food')).toBeOnTheScreen();

    // The subcategory form on top loads its own (empty) fields into the shared store...
    await act(async () =>
      useCategoryForm.getState().load({
        id: null,
        name: '',
        type: 'expense',
        parentId: CATEGORIES.food,
        icon: 'tag',
        color: 'orange',
      }),
    );
    expect(screen.queryByTestId('category-form')).toBeNull();

    // ...and swiping it away brings Edit back with Food, not a blank sheet.
    await act(async () => mockOnFocus());
    expect(await screen.findByDisplayValue('Food')).toBeOnTheScreen();
  });

  test('New: creates it in the tab’s type with icon and color', async () => {
    const services = await createTestServices();
    const user = await show(services, <CategoryFormSheet />, { type: 'expense' });
    await user.type(await screen.findByLabelText('Name'), 'Coffee');
    await user.press(screen.getByTestId('color-teal'));
    await user.press(screen.getByTestId('icon-coffee'));
    await user.press(screen.getByRole('button', { name: 'Create category' }));

    const created = await services.categories.findCategoryByName('Coffee');
    expect(created).toMatchObject({
      type: 'expense',
      icon: 'coffee',
      color: 'teal',
      parentId: null,
    });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  test('a duplicate name shows which category already has it', async () => {
    const user = await show(await createTestServices(), <CategoryFormSheet />, { type: 'income' });
    await user.type(await screen.findByLabelText('Name'), 'food');
    await user.press(screen.getByRole('button', { name: 'Create category' }));
    expect(await screen.findByTestId('name-error')).toHaveTextContent(
      'You already have a category called Food (Expenses).',
    );
  });

  test('from a picker it publishes the new category for selection', async () => {
    const user = await show(await createTestServices(), <CategoryFormSheet />, {
      type: 'expense',
      from: 'picker',
    });
    await user.type(await screen.findByLabelText('Name'), 'Pets');
    await user.press(screen.getByRole('button', { name: 'Create category' }));
    expect(useCreatedCategory.getState().created).toMatchObject({ name: 'Pets' });
  });

  test('Edit: a used category’s type is locked; built-ins keep their name', async () => {
    const services = await createTestServices();
    await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
      description: '',
      day: services.calendar.today(),
    });
    await show(services, <CategoryFormSheet />, { id: CATEGORIES.food });
    expect(
      await screen.findByText(
        'Used in 1 entry, so the type can’t change. Create a new category instead.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(/1 entry · MXN 250.00 this month/)).toBeOnTheScreen();
  });

  test('Edit Fees: only icon and color; no hide or delete', async () => {
    const services = await createTestServices();
    const user = await show(services, <CategoryFormSheet />, { id: CATEGORIES.fees });
    expect(await screen.findByLabelText('Name')).toHaveProp('editable', false);
    expect(screen.queryByTestId('category-delete')).not.toBeOnTheScreen();
    await user.press(screen.getByTestId('color-blue'));
    await user.press(screen.getByRole('button', { name: 'Save' }));
    expect((await services.categories.getCategory(CATEGORIES.fees))?.color).toBe('blue');
  });
});

test('Edit: a subcategory moves to another parent through Subcategory of', async () => {
  const services = await createTestServices();
  const groceries = await services.createCategory({
    name: 'Groceries',
    type: 'expense',
    parentId: null,
    icon: 'shopping-cart',
    color: 'green',
  });
  const market = await services.createCategory({
    name: 'Market',
    type: 'expense',
    parentId: groceries.id,
    icon: 'store',
    color: 'green',
  });
  const user = await show(services, <CategoryFormSheet />, { id: market.id });
  await user.press(await screen.findByRole('button', { name: 'Subcategory of, Groceries' }));
  const options = lastSheet().options as string[];
  await chooseInSheet(options.indexOf('Food'));
  await user.press(screen.getByRole('button', { name: 'Save' }));
  expect((await services.categories.getCategory(market.id))?.parentId).toBe(CATEGORIES.food);
});
