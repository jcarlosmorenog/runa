import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CurrencyCode } from '@/domain/money';
import { sanitizeAmountInput } from '@/shared/format';

import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';
import { CategoryIcon } from './category-icon';

type ExchangeAmountFieldProps = {
  /** YOU SEND / YOU RECEIVE */
  caption: string;
  value: string;
  onChangeText: (text: string) => void;
  /** Shown in gray when nothing is typed (the Banxico estimate). */
  estimate?: string;
  /** Under the amount while the estimate shows: "Estimated · enter what your bank gave you". */
  estimateHint?: string;
  account: { name: string; currency: CurrencyCode; icon: string; color: string };
  accountLabel: string;
  onPressAccount: () => void;
  testID?: string;
};

/** One side of an exchange (Flow 3 C): big amount + the account chip that picks the side. */
export function ExchangeAmountField({
  caption,
  value,
  onChangeText,
  estimate,
  estimateHint,
  account,
  accountLabel,
  onPressAccount,
  testID,
}: ExchangeAmountFieldProps) {
  const { colors } = useTheme();
  const showingEstimate = value === '' && !!estimate;
  return (
    <View style={[styles.block, { backgroundColor: colors.fieldBg }]}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{caption}</Text>
      <View style={styles.row}>
        <TextInput
          value={value}
          onChangeText={(text) => onChangeText(sanitizeAmountInput(text, account.currency))}
          keyboardType="decimal-pad"
          placeholder={estimate ?? '0.00'}
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel={estimate ? `${caption}, ${estimate}` : caption}
          testID={testID}
          style={[typography.amountHero, styles.input, { color: colors.textPrimary }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${accountLabel}, ${account.name} · ${account.currency}`}
          onPress={onPressAccount}
          testID={testID && `${testID}-account`}
          style={[styles.chip, { backgroundColor: colors.surface }]}
        >
          <CategoryIcon icon={account.icon} color={account.color} size="tiny" />
          <Text numberOfLines={1} style={[styles.chipLabel, { color: colors.textPrimary }]}>
            {account.name} · {account.currency}
          </Text>
          <Icon name="chevron-down" size={16} color={colors.textTertiary} />
        </Pressable>
      </View>
      {showingEstimate && estimateHint && (
        <Text style={[typography.subhead, { color: colors.textTertiary }]}>{estimateHint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.xs,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    paddingLeft: spacing.xxl,
    paddingRight: spacing.xl,
    borderRadius: radius.field + 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  input: {
    flex: 1,
    minWidth: 120,
    fontSize: 26,
    letterSpacing: 0,
    paddingVertical: spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '60%',
    minHeight: 34,
    paddingLeft: 5,
    paddingRight: spacing.md,
    borderRadius: 17,
  },
  chipLabel: {
    flexShrink: 1,
    fontSize: 12.5,
    fontWeight: '700',
  },
});
