import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Statement } from '@/domain/finance';
import { negate } from '@/domain/money';
import { formatDayMonth, formatMonthYear } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AmountText, Badge, ListDivider, Surface, spacing, typography, useTheme } from '@/ui';

const TONE = {
  paid: 'success',
  partial: 'warning',
  unpaid: 'expense',
  nothing_due: 'neutral',
} as const;

type StatementScreenProps = {
  accountId: string;
  closedOn: string;
  /** Its payments and charges (Ledger feature), composed by the route. */
  entries: (statement: Statement) => ReactNode;
};

/** Flow 5 D · Statement detail: one statement's total, status, payments and charges. */
export function StatementScreen({ accountId, closedOn, entries }: StatementScreenProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const status = useObservable(services.ledger.cardStatus(accountId, services.calendar.today()));
  const statement = status?.history.find((s) => s.closedOn === closedOn);
  if (!statement) return <View style={{ flex: 1, backgroundColor: colors.screenBg }} />;

  const month = formatMonthYear(statement.closedOn, language);
  const day = (value: string) => formatDayMonth(value as Statement['closedOn'], language);
  const line =
    statement.status === 'paid' && statement.lastPaymentOn
      ? t('cards.statementPaidOn', {
          closed: day(statement.closedOn),
          due: day(statement.dueOn),
          paid: day(statement.lastPaymentOn),
        })
      : t('cards.statementLine', { closed: day(statement.closedOn), due: day(statement.dueOn) });

  return (
    <>
      <Stack.Screen options={{ title: month }} />
      <ScrollView
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="statement-detail"
      >
        <View style={styles.head}>
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {t('cards.statementTitle', { month })}
          </Text>
          <View style={styles.amount}>
            <AmountText
              value={statement.toPay}
              size="hero"
              sign="negativeOnly"
              colored={false}
              testID="statement-total"
            />
            <Badge tone={TONE[statement.status]} label={t(`cards.status.${statement.status}`)} />
          </View>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{line}</Text>
        </View>
        <Surface padded={false}>
          <Row
            label={t('cards.statementCharges')}
            value={statement.overridden ? statement.toPay : statement.charges}
          />
          {statement.msiDue.amountMinor > 0 && (
            <>
              <ListDivider inset={spacing.gutter} />
              <Row label={t('cards.msiInstallments')} value={statement.msiDue} />
            </>
          )}
          <ListDivider inset={spacing.gutter} />
          <Row label={t('cards.payments')} value={negate(statement.paid)} />
        </Surface>
        {entries(statement)}
      </ScrollView>
    </>
  );
}

function Row({ label, value }: { label: string; value: Statement['paid'] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[typography.body, styles.flex, styles.regular, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <AmountText value={value} sign="negativeOnly" colored={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl + 4,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: 96,
  },
  head: {
    gap: spacing.sm,
  },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  flex: {
    flex: 1,
  },
  regular: {
    fontWeight: '400',
  },
});
