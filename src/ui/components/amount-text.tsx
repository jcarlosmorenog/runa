import { StyleSheet, Text, View } from 'react-native';

import type { Money } from '@/domain/money';
import { type AmountSign, formatAmount, spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';

import { spacing, typography, useTheme } from '../tokens';

const HIDDEN = '•••••';

const SIZES = {
  hero: { amount: typography.amountHero, code: typography.codeLarge },
  tile: { amount: typography.amountTile, code: typography.code },
  row: { amount: typography.amountRow, code: typography.code },
} as const;

type AmountTextProps = {
  value: Money;
  size?: keyof typeof SIZES;
  sign?: AmountSign;
  /** Green when positive, red when negative. Off for totals drawn in the text color (Net balance). */
  colored?: boolean;
  /** Where the currency code goes: beside the amount (Net balance) or under it (day list rows). */
  code?: 'none' | 'after' | 'below';
  /** Overrides the sign color: a loan's remaining principal is red though shown positive. */
  tone?: 'income' | 'expense';
  testID?: string;
};

/**
 * The one way to show money: formatted digits, sign color and Hide amounts (•••••, Flow 9 E).
 * VoiceOver reads the whole thing once, with the currency name ("-250.00 Mexican pesos").
 */
export function AmountText({
  value,
  size = 'row',
  sign = 'exceptZero',
  colored = true,
  code = 'none',
  tone,
  testID,
}: AmountTextProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const hidden = useHideAmounts((s) => s.hidden);

  const color = tone
    ? colors[tone]
    : !colored
      ? colors.textPrimary
      : value.amountMinor > 0
        ? colors.income
        : value.amountMinor < 0
          ? colors.expense
          : colors.textPrimary;
  const codeColor = size === 'hero' ? colors.textSecondary : colors.textTertiary;

  return (
    <View
      accessible
      accessibilityLabel={hidden ? t('amount.hidden') : spokenAmount(value, language)}
      testID={testID}
      style={code === 'after' ? styles.after : code === 'below' ? styles.below : undefined}
    >
      {/* A number never wraps mid-digit: at large text sizes it shrinks to fit instead. */}
      <Text numberOfLines={1} adjustsFontSizeToFit style={[SIZES[size].amount, { color }]}>
        {hidden ? HIDDEN : formatAmount(value, sign)}
      </Text>
      {code !== 'none' && (
        <Text style={[SIZES[size].code, { color: codeColor }]}>{value.currency}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  after: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  below: {
    alignItems: 'flex-end',
    gap: spacing.xxs,
  },
});
