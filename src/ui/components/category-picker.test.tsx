import { render, screen, userEvent } from '@testing-library/react-native';

import { aCategory } from '@/testing/fixtures';

import { CategoryPicker } from './category-picker';

const CATEGORIES = [
  aCategory({ id: 'food', name: 'Food' }),
  aCategory({ id: 'cafe', name: 'Café', parentId: 'food', sortOrder: 1 }),
  aCategory({ id: 'cars', name: 'Cars', sortOrder: 2 }),
];

describe('CategoryPicker', () => {
  test('Recent on top, then parents with their subcategories', async () => {
    await render(
      <CategoryPicker
        categories={CATEGORIES}
        recentIds={['cars']}
        selectedId="cafe"
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole('header', { name: 'Recent' })).toBeOnTheScreen();
    expect(screen.getAllByText('Cars')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Café' })).toBeSelected();
  });

  test('search ignores case and accents', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    await render(<CategoryPicker categories={CATEGORIES} recentIds={[]} onSelect={onSelect} />);

    await user.type(screen.getByPlaceholderText('Search'), 'CAFE');
    expect(screen.queryByText('Cars')).not.toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Café' }));
    expect(onSelect).toHaveBeenCalledWith('cafe');

    await user.clear(screen.getByPlaceholderText('Search'));
    await user.type(screen.getByPlaceholderText('Search'), 'zzz');
    expect(screen.getByText('No categories match.')).toBeOnTheScreen();
  });
});
