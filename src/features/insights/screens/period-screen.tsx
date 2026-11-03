import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Period } from '@/domain/insights';
import { localDate } from '@/domain/time';
import { formatDayRange } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AmountText, Surface, spacing, typography, useTheme } from '@/ui';

export type PeriodKind = 'income' | 'expense' | 'net';

type PeriodScreenProps = {
  /** YYYY-MM-DD, from the route. */
  month: string;
  kind: PeriodKind;
  /** The period's entries of these kinds, by category (the Ledger's rows). */
  renderEntries: (period: Period, kinds: readonly ('income' | 'expense')[]) => ReactNode;
};

const KINDS: Record<PeriodKind, readonly ('income' | 'expense')[]> = {
  income: ['income'],
  expense: ['expense'],
  net: ['income', 'expense'],
};

/** Flow 8 C · Tile drill-down: the Income / Expenses / Net total on top, then its entries. */
export function PeriodScreen({ month, kind, renderEntries }: PeriodScreenProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const view = useObservable(services.ledger.insights(localDate(month), services.calendar.today()));
  if (!view) return null;
  const { income, expenses, net } = view.totals;
  const total =
    kind === 'income'
      ? income
      : kind === 'expense'
        ? { ...expenses, amountMinor: -expenses.amountMinor }
        : net;
  const title =
    kind === 'income'
      ? t('insights.income')
      : kind === 'expense'
        ? t('insights.expenses')
        : t('insights.net');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="insights-period"
    >
      <Stack.Screen options={{ title }} />
      <Surface>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {formatDayRange(view.period.from, view.period.to, language)}
        </Text>
        <AmountText
          value={total}
          size="hero"
          sign="exceptZero"
          tone={kind === 'income' ? 'income' : kind === 'expense' ? 'expense' : undefined}
          testID="insights-period-total"
        />
        {kind !== 'income' && (
          <Text style={[typography.subhead, styles.note, { color: colors.textTertiary }]}>
            {t('insights.feesNote')}
          </Text>
        )}
      </Surface>
      <View>{renderEntries(view.period, KINDS[kind])}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 4,
  },
  note: {
    marginTop: spacing.sm,
  },
});
