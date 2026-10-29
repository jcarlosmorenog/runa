import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Dimensions, Text } from 'react-native';

import { Badge } from './badge';
import { ListRow } from './list-row';

describe('ListRow', () => {
  test('shows title, subtitle, badges and trailing content', async () => {
    await render(
      <ListRow
        title="Internet Telmex"
        subtitle="BBVA Débito → Services"
        badges={<Badge label="Scheduled" icon="clock" />}
        trailing={<Text>−589.00</Text>}
      />,
    );
    for (const text of ['Internet Telmex', 'BBVA Débito → Services', 'Scheduled', '−589.00']) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
  });

  test('is a button with the given label when it has an action', async () => {
    const onPress = jest.fn();
    await render(
      <ListRow
        title="Tacos El Güero"
        subtitle="BBVA Débito → Food"
        accessibilityLabel="Expense, Food, BBVA Débito, -250.00 Mexican pesos"
        onPress={onPress}
      />,
    );
    await userEvent.setup().press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button')).toHaveAccessibleName(
      'Expense, Food, BBVA Débito, -250.00 Mexican pesos',
    );
  });

  test('without an action it is not a button', async () => {
    await render(<ListRow title="Fees" />);
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  test('at accessibility text sizes the title wraps instead of truncating', async () => {
    const window = { width: 430, height: 932, scale: 3, fontScale: 1 };
    const setFontScale = (fontScale: number) =>
      act(() => Dimensions.set({ window: { ...window, fontScale }, screen: window }));

    await render(<ListRow title="Tacos El Güero" />);
    await setFontScale(1);
    expect(screen.getByText('Tacos El Güero')).toHaveProp('numberOfLines', 1);

    await setFontScale(3.1);
    expect(screen.getByText('Tacos El Güero')).not.toHaveProp('numberOfLines');
  });
});
