import { StyleSheet, Text, View } from 'react-native';

import type { Money } from '@/domain/money';
import type { InsightsView } from '@/domain/ports';
import { formatDayRange, formatPercent } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { AmountText, Icon, radius, spacing, typography, useTheme } from '@/ui';

import { InsightsCard } from './card';

/**
 * Flow 8 A · This month: Income · Expenses · Net (the Ledger's Net balance, R8), each against
 * the same days of last month (or the full previous month for a past month).
 */
export function ThisMonthCard({ view }: { view: InsightsView }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { totals, previousTotals } = view;
  const range = formatDayRange(view.period.from, view.period.to, language);
  const empty = totals.income.amountMinor === 0 && totals.expenses.amountMinor === 0;
  return (
    <InsightsCard
      title={t('insights.thisMonth')}
      right={
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {previousTotals
            ? t('insights.vs', {
                from: range,
                to: formatDayRange(view.previousPeriod.from, view.previousPeriod.to, language),
              })
            : range}
        </Text>
      }
      testID="insights-this-month"
    >
      {empty ? (
        <View style={styles.empty}>
          <Icon name="receipt-text" size={22} color={colors.textTertiary} />
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {t('insights.noEntries')}
          </Text>
          <Text style={[typography.subhead, styles.center, { color: colors.textTertiary }]}>
            {t('insights.noEntriesHint')}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.tiles}>
            <Tile
              label={t('insights.income')}
              value={totals.income}
              previous={previousTotals?.income ?? null}
              tone="income"
              testID="insights-income"
            />
            <Tile
              label={t('insights.expenses')}
              value={{ ...totals.expenses, amountMinor: -totals.expenses.amountMinor }}
              previous={previousTotals?.expenses ?? null}
              raw={totals.expenses}
              tone="expense"
              testID="insights-expenses"
            />
            <Tile
              label={t('insights.net')}
              value={totals.net}
              previous={previousTotals?.net ?? null}
              testID="insights-net"
            />
          </View>
          <Text style={[typography.subhead, { color: colors.textTertiary }]}>
            {t('insights.netNote')}
          </Text>
        </>
      )}
    </InsightsCard>
  );
}

type TileProps = {
  label: string;
  value: Money;
  previous: Money | null;
  /** Compared with `previous` instead of `value` (expenses are shown negative). */
  raw?: Money;
  tone?: 'income' | 'expense';
  testID: string;
};

function Tile({ label, value, previous, raw, tone, testID }: TileProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const { formatWholeAmount, masked } = useMaskedAmounts();
  const now = (raw ?? value).amountMinor;
  const change =
    previous && previous.amountMinor !== 0
      ? (now - previous.amountMinor) / Math.abs(previous.amountMinor)
      : null;
  const compare = !previous
    ? t('insights.firstMonthCompare')
    : t('insights.change', {
        arrow: change === null || change >= 0 ? '▲' : '▼',
        percent: masked ? '•••' : change === null ? '—' : formatPercent(Math.abs(change)),
        amount: formatWholeAmount(previous),
      });
  return (
    <View style={[styles.tile, { backgroundColor: colors.fieldBg }]} testID={testID}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{label}</Text>
      <AmountText value={value} size="tile" sign="exceptZero" tone={tone} />
      <Text style={[typography.code, { color: colors.textSecondary }]}>{compare}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  tile: {
    flex: 1,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.field,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  center: {
    textAlign: 'center',
  },
});
