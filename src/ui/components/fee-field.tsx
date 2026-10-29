import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CurrencyCode } from '@/domain/money';
import { sanitizeAmountInput } from '@/shared/format';

import { Icon } from '../primitives/icon';
import { radius, spacing, useTheme } from '../tokens';

type FeeFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  currency: CurrencyCode;
  removeLabel: string;
  onRemove: () => void;
  testID?: string;
};

/** The fee row on a transfer or exchange (Flow 3 A): amount in the From currency, ✕ removes it. */
export function FeeField({
  label,
  value,
  onChangeText,
  currency,
  removeLabel,
  onRemove,
  testID,
}: FeeFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { backgroundColor: colors.fieldBg }]}>
      <Icon name="receipt-text" size={17} color={colors.textSecondary} />
      <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={(text) => onChangeText(sanitizeAmountInput(text, currency))}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={label}
        autoFocus
        testID={testID}
        style={[styles.input, { color: colors.textPrimary }]}
      />
      <Text style={[styles.code, { color: colors.textSecondary }]}>{currency}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        hitSlop={10}
        onPress={onRemove}
      >
        <Icon name="circle-x" size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingLeft: spacing.xl,
    paddingRight: spacing.lg,
    borderRadius: radius.field,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    flex: 1,
    textAlign: 'right',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingVertical: spacing.md,
  },
  code: {
    fontSize: 11,
    fontWeight: '700',
  },
});
