import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { formatDay, formatMonthYear } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  Badge,
  CategoryIcon,
  DirectionIcon,
  ListDivider,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

const TONE = { billed: 'success', this_cycle: 'warning', upcoming: 'neutral' } as const;

/** Flow 5 D · MSI plan detail: the purchase, its progress, and the statement of each installment. */
export function MsiPlanScreen({
  accountId,
  transactionId,
}: {
  accountId: string;
  transactionId: string;
}) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const status = useObservable(services.ledger.cardStatus(accountId, services.calendar.today()));
  const entries = useObservable(services.ledger.accountEntries(accountId)) ?? [];
  const plan = status?.plans.find((p) => p.transactionId === transactionId);
  const entry = entries.find((e) => e.id === transactionId);
  if (!plan) return <View style={{ flex: 1, backgroundColor: colors.screenBg }} />;

  const categoryName = entry?.category?.name ?? t('ledger.uncategorized');
  const title = entry?.description || categoryName;
  const money = (value: typeof plan.total) =>
    `${value.currency} ${formatAmount(value, 'negativeOnly')}`;

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="msi-plan"
      >
        <View style={styles.header}>
          {entry?.category ? (
            <CategoryIcon icon={entry.category.icon} color={entry.category.color} />
          ) : (
            <DirectionIcon direction="out" />
          )}
          <View style={styles.flex}>
            <Text
              accessibilityRole="header"
              style={[typography.title, { color: colors.textPrimary }]}
            >
              {title}
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('cards.msiBought', {
                category: categoryName,
                day: formatDay(plan.purchasedOn, language),
              })}
            </Text>
          </View>
        </View>

        <Surface padded={false}>
          <Row label={t('cards.msiTotal')}>
            <AmountText value={plan.total} sign="negativeOnly" colored={false} testID="msi-total" />
          </Row>
          <ListDivider inset={spacing.gutter} />
          <Row label={t('cards.msiMonths')}>
            <Value
              text={t('cards.msiMonthsValue', { months: plan.months, amount: money(plan.monthly) })}
            />
          </Row>
          <ListDivider inset={spacing.gutter} />
          <Row label={t('cards.msiBilled')}>
            <Value text={t('cards.msiBilledValue', { billed: plan.billed, months: plan.months })} />
          </Row>
          <ListDivider inset={spacing.gutter} />
          <Row label={t('cards.msiLeft')}>
            <AmountText value={plan.left} sign="negativeOnly" colored={false} testID="msi-left" />
          </Row>
        </Surface>

        <Surface padded={false} testID="msi-installments">
          <View style={styles.sectionHead}>
            <Text style={[typography.headline, styles.flex, { color: colors.textPrimary }]}>
              {t('cards.installments')}
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>{plan.months}</Text>
          </View>
          {plan.schedule.map((installment) => (
            <View
              key={installment.number}
              accessible
              style={[
                styles.installment,
                installment.state === 'this_cycle' && { backgroundColor: colors.accentSoft },
              ]}
              testID={`installment-${installment.number}`}
            >
              <Text style={[typography.subhead, styles.number, { color: colors.textTertiary }]}>
                {installment.number}
              </Text>
              <Text
                style={[
                  typography.body,
                  styles.flex,
                  {
                    color:
                      installment.state === 'upcoming' ? colors.textSecondary : colors.textPrimary,
                  },
                ]}
              >
                {t('cards.installmentStatement', {
                  month: formatMonthYear(installment.statement, language),
                })}
              </Text>
              <AmountText value={installment.amount} sign="negativeOnly" colored={false} />
              <Badge
                tone={TONE[installment.state]}
                label={t(`cards.installmentState.${installment.state}`)}
              />
            </View>
          ))}
        </Surface>
      </ScrollView>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[typography.body, styles.flex, styles.regular, { color: colors.textSecondary }]}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function Value({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={[typography.body, { color: colors.textPrimary }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl + 4,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: 96,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  flex: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  regular: {
    fontWeight: '400',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
  },
  installment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  number: {
    width: 18,
  },
});
