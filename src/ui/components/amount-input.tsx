import { StyleSheet, Text, TextInput, View } from 'react-native';

import type { CurrencyCode } from '@/domain/money';
import { sanitizeAmountInput } from '@/shared/format';

import { radius, spacing, typography, useTheme } from '../tokens';

type AmountInputProps = {
  /** What's typed, e.g. `250.5`. Parse it with shared/format parseAmountInput. */
  value: string;
  onChangeText: (text: string) => void;
  currency: CurrencyCode;
  accessibilityLabel: string;
  autoFocus?: boolean;
  /** Smaller figures for secondary amounts (a card's limit). */
  compact?: boolean;
  /** Gray estimate shown until something is typed (Flow 3 / Flow 6 loan amount); 0.00 by default. */
  placeholder?: string;
  testID?: string;
};

/**
 * Amount with the account's currency beside it, on the system decimal pad (Flow 2 B). Forms
 * always show what you type, even with Hide amounts on (Flow 9 E).
 */
export function AmountInput({
  value,
  onChangeText,
  currency,
  accessibilityLabel,
  autoFocus,
  compact = false,
  placeholder = '0.00',
  testID,
}: AmountInputProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, compact && styles.compact, { backgroundColor: colors.fieldBg }]}>
      <View style={[styles.currency, { backgroundColor: colors.surface }]}>
        <Text style={[styles.code, { color: colors.textSecondary }]}>{currency}</Text>
      </View>
      <TextInput
        value={value}
        onChangeText={(text) => onChangeText(sanitizeAmountInput(text, currency))}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={accessibilityLabel}
        autoFocus={autoFocus}
        testID={testID}
        style={[
          compact ? typography.amountTile : typography.amountHero,
          styles.input,
          { color: colors.textPrimary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 58,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.field + 2,
  },
  compact: {
    minHeight: 46,
    paddingHorizontal: spacing.xl,
  },
  currency: {
    justifyContent: 'center',
    minHeight: 26,
    paddingHorizontal: spacing.md,
    borderRadius: radius.tileTiny,
  },
  code: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    flex: 1,
    letterSpacing: 0,
    paddingVertical: spacing.sm,
  },
});
