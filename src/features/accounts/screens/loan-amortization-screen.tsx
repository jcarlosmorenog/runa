import { Stack } from 'expo-router';
import { type ComponentRef, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { type LoanTableRow, loanTable } from '@/application/loans';
import { useServices } from '@/di';
import { formatMonthYear } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Icon, Notice, radius, spacing, typography, useTheme } from '@/ui';

const COLUMNS = [
  { key: 'number', flex: 0.6 },
  { key: 'date', flex: 1.1 },
  { key: 'payment', flex: 1.4 },
  { key: 'principal', flex: 1.4 },
  { key: 'interest', flex: 1.3 },
  { key: 'vat', flex: 1 },
  { key: 'balance', flex: 1.7 },
] as const;
const HEADINGS = {
  number: 'loans.colNumber',
  date: 'loans.colDate',
  payment: 'loans.colPayment',
  principal: 'loans.colPrincipal',
  interest: 'loans.colInterest',
  vat: 'loans.colVat',
  balance: 'loans.colBalance',
} as const;

/**
 * Flow 5 E · Amortization: paid rows ✓ with the real split, the next one highlighted, future
 * ones gray. The header sticks; the table opens on the next payment.
 */
export function LoanAmortizationScreen({ accountId }: { accountId: string }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const view = useObservable(services.ledger.loan(accountId));
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const jumped = useRef(false);
  if (!view) return <View style={{ flex: 1, backgroundColor: colors.screenBg }} />;

  const table = loanTable(view);
  const amount = (m: LoanTableRow['payment']) => formatAmount(m, 'negativeOnly');
  const cells = (row: LoanTableRow): Record<(typeof COLUMNS)[number]['key'], string> => ({
    number: String(row.number),
    date: formatMonthYear(row.dueOn, language),
    payment: amount(row.payment),
    principal: amount(row.principal),
    interest: amount(row.interest),
    vat: amount(row.vat),
    balance: amount(row.balanceAfter),
  });

  return (
    <>
      <Stack.Screen options={{ title: view.account.name }} />
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        stickyHeaderIndices={[1]}
        testID="loan-amortization"
      >
        <View style={styles.title}>
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, styles.flex, { color: colors.textPrimary }]}
          >
            {t('loans.amortization')}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('loans.paymentsCount', {
              count: table.rows.length,
              currency: view.account.currency,
            })}
          </Text>
        </View>
        {/* The sticky wrapper takes over its child's layout, so the row sits inside a plain View. */}
        <View style={{ backgroundColor: colors.screenBg }}>
          <View
            style={[styles.row, styles.head]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {COLUMNS.map((c) => (
              <Text
                key={c.key}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  typography.code,
                  styles.cell,
                  { flex: c.flex, color: colors.textSecondary },
                  c.key !== 'date' && c.key !== 'number' && styles.right,
                ]}
              >
                {t(HEADINGS[c.key])}
              </Text>
            ))}
          </View>
        </View>
        <View style={[styles.rows, { backgroundColor: colors.surface }]}>
          {table.rows.map((row) => {
            const values = cells(row);
            const tint = row.state === 'future' ? colors.textSecondary : colors.textPrimary;
            return (
              <View
                key={row.id}
                accessible
                accessibilityLabel={t(
                  row.state === 'paid' ? 'loans.paidRowA11y' : 'loans.rowA11y',
                  {
                    number: row.number,
                    date: values.date,
                    payment: values.payment,
                    balance: values.balance,
                  },
                )}
                onLayout={(e) => {
                  if (row.state !== 'next' || jumped.current) return;
                  jumped.current = true;
                  scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - 80) });
                }}
                style={[
                  styles.row,
                  { borderTopColor: colors.border },
                  row.state === 'next' && { backgroundColor: colors.warningSoft },
                ]}
                testID={`loan-row-${row.number}`}
              >
                {COLUMNS.map((c) =>
                  c.key === 'number' && row.state === 'paid' ? (
                    <View key={c.key} style={[styles.cell, { flex: c.flex }]}>
                      <Icon name="circle-check" size={13} color={colors.accent} />
                    </View>
                  ) : (
                    <Text
                      key={c.key}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[
                        styles.number,
                        styles.cell,
                        { flex: c.flex, color: tint },
                        row.state === 'next' && styles.bold,
                        c.key !== 'date' && c.key !== 'number' && styles.right,
                      ]}
                    >
                      {values[c.key]}
                    </Text>
                  ),
                )}
              </View>
            );
          })}
        </View>
        <Notice text={t('loans.tableNote')} />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 96,
  },
  flex: {
    flex: 1,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  head: {
    paddingVertical: spacing.sm,
  },
  rows: {
    borderRadius: radius.field,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cell: {
    minWidth: 0,
  },
  number: {
    fontSize: 10.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  bold: {
    fontWeight: '700',
  },
  right: {
    textAlign: 'right',
  },
});
