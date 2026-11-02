import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { CurrencyCode } from '@/domain/money';
import { MINUS, sanitizeAmountInput } from '@/shared/format';

import { spacing, useTheme } from '../tokens';

type HeroAmountInputProps = {
  value: string;
  onChangeText: (text: string) => void;
  currency: CurrencyCode;
  /** Colors and sign like AmountText: expense −red, income +green, move neutral. */
  tone: 'expense' | 'income' | 'move';
  /** `medium` for the two sides of an exchange. */
  size?: 'large' | 'medium';
  /** Gray hint while empty: the last amount when it changes each time (Flow 4 B). */
  placeholder?: string;
  /** Keypad up on open (an amount that must be typed). */
  autoFocus?: boolean;
  accessibilityLabel: string;
  testID?: string;
};

/** The Edit sheet's big, centered, editable amount ("Tap to edit amount", Flow 2 D). */
export function HeroAmountInput({
  value,
  onChangeText,
  currency,
  tone,
  size = 'large',
  placeholder = '0.00',
  autoFocus = false,
  accessibilityLabel,
  testID,
}: HeroAmountInputProps) {
  const { colors } = useTheme();
  const color =
    tone === 'expense' ? colors.expense : tone === 'income' ? colors.income : colors.textPrimary;
  const sign = tone === 'expense' ? MINUS : tone === 'income' ? '+' : '';
  const fontSize = size === 'large' ? 40 : 24;
  return (
    <View style={styles.row}>
      {sign !== '' && <Text style={[styles.amount, { fontSize, color }]}>{sign}</Text>}
      <TextInput
        value={value}
        onChangeText={(text) => onChangeText(sanitizeAmountInput(text, currency))}
        keyboardType="decimal-pad"
        // Tapping selects the amount, so typing replaces it.
        selectTextOnFocus
        placeholder={placeholder}
        autoFocus={autoFocus}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={[styles.amount, styles.input, { fontSize, color }]}
      />
      <Text style={[styles.code, { color: colors.textSecondary }]}>{currency}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  amount: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  input: {
    minWidth: 60,
    textAlign: 'center',
    paddingVertical: 0,
  },
  code: {
    fontSize: 14,
    fontWeight: '700',
  },
});
