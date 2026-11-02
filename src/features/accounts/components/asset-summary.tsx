import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Account } from '@/domain/accounts';
import type { Money } from '@/domain/money';
import { formatAmount, formatDayMonth, formatWholeAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  Icon,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

/** Flow 5 G (first part): What is it worth (my estimate)? Value, since purchase, linked loan. */
export function AssetSummary({ account, value }: { account: Account; value: Money }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const terms = account.assetTerms;
  const loan = useObservable(services.ledger.loan(terms?.linkedLoanId ?? ''));
  const kind = terms ? t(`assets.kind_${terms.kind}`) : t('pickers.accountType.asset');
  const price = terms?.purchasePrice ?? null;
  const change =
    price && price.amountMinor > 0
      ? ((value.amountMinor - price.amountMinor) / price.amountMinor) * 100
      : null;
  const changeText =
    change === null
      ? ''
      : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(Math.round(change))} %`;

  return (
    <View style={styles.summary}>
      <View style={styles.header}>
        <CategoryIcon icon={account.icon} color={account.color} />
        <View style={styles.flex}>
          <Text
            accessibilityRole="header"
            style={[typography.title, { color: colors.textPrimary }]}
          >
            {account.name}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {kind} · {account.currency}
          </Text>
        </View>
      </View>
      <View style={styles.value}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>{t('assets.value')}</Text>
        <AmountText
          value={value}
          size="hero"
          sign="negativeOnly"
          colored={false}
          code="after"
          testID="asset-value"
        />
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {terms?.acquiredOn
            ? t('assets.estimate', { date: formatDayMonth(terms.acquiredOn, language) })
            : t('assets.estimateNoDate')}
        </Text>
      </View>
      {price && (
        <Surface testID="asset-since">
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {t('assets.sincePurchase')}
          </Text>
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {t('assets.boughtFor', { amount: formatWholeAmount(price), change: changeText })}
          </Text>
        </Surface>
      )}
      {loan && (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/accounts/[id]', params: { id: loan.account.id } })
          }
          style={({ pressed }) => [
            styles.link,
            { backgroundColor: colors.surface },
            pressed && styles.pressed,
          ]}
          testID="asset-linked-loan"
        >
          <CategoryIcon icon={loan.account.icon} color={loan.account.color} size="small" />
          <View style={styles.flex}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('assets.linkedLoan')}
            </Text>
            <Text style={[typography.body, { color: colors.textPrimary }]}>
              {t('assets.loanLeft', {
                name: loan.account.name,
                amount: formatAmount(loan.owed, 'negativeOnly'),
              })}
            </Text>
          </View>
          <Icon name="chevron-right" size={16} color={colors.textTertiary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.xl,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  value: {
    gap: spacing.xs,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  pressed: {
    opacity: 0.6,
  },
});
