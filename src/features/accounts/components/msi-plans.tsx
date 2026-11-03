import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { InstallmentPlanStatus } from '@/domain/finance';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  DirectionIcon,
  Icon,
  ListDivider,
  Surface,
  categoryColors,
  isCategoryColor,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

/** Flow 5 D · Interest-free installments: each MSI purchase with its progress and what's left. */
export function MsiPlans({
  accountId,
  plans,
}: {
  accountId: string;
  plans: readonly InstallmentPlanStatus[];
}) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const entries = useObservable(services.ledger.accountEntries(accountId)) ?? [];
  if (plans.length === 0) return null;

  return (
    <Surface padded={false} testID="card-msi">
      <View style={styles.header}>
        <Text style={[typography.headline, styles.flex, { color: colors.textPrimary }]}>
          {t('cards.msiTitle')}
        </Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('cards.msiTag')}
        </Text>
      </View>
      {plans.map((plan, index) => {
        const entry = entries.find((e) => e.id === plan.transactionId);
        const title = entry?.description || entry?.category?.name || t('ledger.uncategorized');
        const color = entry?.category?.color ?? 'gray';
        const fill = isCategoryColor(color) ? categoryColors[color] : colors.accent;
        return (
          <View key={plan.transactionId}>
            {index > 0 && <ListDivider inset={spacing.gutter} />}
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/accounts/msi',
                  params: { id: accountId, tx: plan.transactionId },
                })
              }
              accessibilityLabel={`${title}, ${t('cards.msiRow', {
                billed: plan.billed,
                months: plan.months,
                amount: formatAmount(plan.monthly, 'negativeOnly'),
              })}`}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              testID={`msi-${title}`}
            >
              <View style={styles.line}>
                {entry?.category ? (
                  <CategoryIcon
                    icon={entry.category.icon}
                    color={entry.category.color}
                    size="medium"
                  />
                ) : (
                  <DirectionIcon direction="out" size="medium" />
                )}
                <View style={styles.flex}>
                  <Text style={[typography.body, { color: colors.textPrimary }]}>{title}</Text>
                  <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                    {t('cards.msiRow', {
                      billed: plan.billed,
                      months: plan.months,
                      amount: `${plan.monthly.currency} ${formatAmount(plan.monthly, 'negativeOnly')}`,
                    })}
                  </Text>
                </View>
                <View style={styles.right}>
                  <AmountText value={plan.left} sign="negativeOnly" colored={false} />
                  <Text style={[typography.code, { color: colors.textTertiary }]}>
                    {t('cards.left')}
                  </Text>
                </View>
                <Icon name="chevron-right" size={16} color={colors.textTertiary} />
              </View>
              <View style={[styles.track, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.fill,
                    { width: `${(plan.billed / plan.months) * 100}%`, backgroundColor: fill },
                  ]}
                />
              </View>
            </Pressable>
          </View>
        );
      })}
    </Surface>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
  },
  flex: {
    flex: 1,
  },
  row: {
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.lg,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  right: {
    alignItems: 'flex-end',
  },
  pressed: {
    opacity: 0.6,
  },
  track: {
    height: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: radius.pill,
  },
});
