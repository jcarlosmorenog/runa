import { StyleSheet, Text, View } from 'react-native';

import type { NetWorthRow } from '@/domain/finance';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { AmountText, CategoryIcon, ListRow, typography, useTheme } from '@/ui';

/** One account on the Accounts tab (Flow 5 A): icon, name, type · currency, balance. */
type AccountRowProps = {
  row: NetWorthRow;
  onPress?: () => void;
  /** VoiceOver Move up / Move down (drag does the same). */
  onMove?: (step: -1 | 1) => void;
};

export function AccountRow({ row, onPress, onMove }: AccountRowProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const { account, balance, inBase } = row;
  const isCard = account.type === 'credit_card';
  const terms = account.cardTerms;
  const subtitle = isCard
    ? [
        terms?.last4 && `•••• ${terms.last4}`,
        terms?.creditLimit &&
          t('accounts.limit', { amount: formatAmount(terms.creditLimit, 'negativeOnly') }),
      ]
        .filter(Boolean)
        .join(' · ') || t('pickers.accountType.credit_card')
    : `${t(`pickers.accountType.${account.type}`)} · ${account.currency}`;
  const foreign = inBase && inBase.currency !== balance.currency && balance.amountMinor !== 0;

  return (
    <ListRow
      title={account.name}
      subtitle={subtitle}
      leading={<CategoryIcon icon={account.icon} color={account.color} />}
      trailing={
        <View style={styles.amount}>
          <AmountText value={balance} sign="negativeOnly" colored={balance.amountMinor < 0} />
          <Text style={[typography.code, { color: colors.textTertiary }]}>
            {isCard && balance.amountMinor < 0
              ? t('accounts.owed').toUpperCase()
              : account.currency}
          </Text>
          {foreign && (
            <Text style={[typography.code, { color: colors.textTertiary }]}>
              {t('accounts.inBase', {
                amount: `${inBase.currency} ${formatAmount(inBase, 'negativeOnly')}`,
              })}
            </Text>
          )}
        </View>
      }
      onPress={onPress}
      accessibilityActions={
        onMove
          ? [
              { name: 'moveUp', label: t('categories.moveUp') },
              { name: 'moveDown', label: t('categories.moveDown') },
            ]
          : undefined
      }
      onAccessibilityAction={(e) => onMove?.(e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
      testID={`account-row-${account.name}`}
    />
  );
}

const styles = StyleSheet.create({
  amount: {
    alignItems: 'flex-end',
  },
});
