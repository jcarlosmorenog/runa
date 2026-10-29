import { render, screen } from '@testing-library/react-native';

import { useHideAmounts } from '@/shared/hide-amounts';
import { mxn } from '@/testing/fixtures';

import { themeColors } from '../tokens';
import { AmountText } from './amount-text';

const { light } = themeColors;

afterEach(() => useHideAmounts.setState({ hidden: false }));

describe('AmountText', () => {
  test('signs and colors by direction', async () => {
    await render(
      <>
        <AmountText value={mxn('44200')} />
        <AmountText value={mxn('-18642.35')} />
      </>,
    );
    expect(screen.getByText('+44,200.00')).toHaveStyle({ color: light.income });
    expect(screen.getByText('−18,642.35')).toHaveStyle({ color: light.expense });
  });

  test('zero has no sign and no color', async () => {
    await render(<AmountText value={mxn(0)} />);
    expect(screen.getByText('0.00')).toHaveStyle({ color: light.textPrimary });
  });

  test('the Net balance total keeps the text color', async () => {
    await render(<AmountText value={mxn('25557.65')} size="hero" colored={false} code="after" />);
    expect(screen.getByText('+25,557.65')).toHaveStyle({ color: light.textPrimary });
    expect(screen.getByText('MXN')).toBeOnTheScreen();
  });

  test('VoiceOver hears one element with the currency name', async () => {
    await render(<AmountText value={mxn(-250)} code="below" testID="amount" />);
    expect(screen.getByTestId('amount')).toHaveAccessibleName('-250.00 Mexican pesos');
  });

  test('Hide amounts masks the digits, keeps code and color', async () => {
    useHideAmounts.setState({ hidden: true });
    await render(<AmountText value={mxn(-250)} code="below" testID="amount" />);
    expect(screen.getByText('•••••')).toHaveStyle({ color: light.expense });
    expect(screen.getByText('MXN')).toBeOnTheScreen();
    expect(screen.queryByText('−250.00')).not.toBeOnTheScreen();
    expect(screen.getByTestId('amount')).toHaveAccessibleName('Amount hidden');
  });
});
