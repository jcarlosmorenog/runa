import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type CurrencyCode, type Money, money } from '@/domain/money';
import type { InsightsView } from '@/domain/ports';
import { formatDayRange } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { AmountText, Icon, radius, spacing, typography, useTheme } from '@/ui';

import { useChangeCopy } from '../hooks/use-change-copy';
import { InsightsCard } from './card';
import { CurrencyChips, useOriginalCurrency } from './original';

/**
 * Flow 8 A · This month: Income · Expenses · Net (the Ledger's Net balance, R8), each against
 * the same days of last month (or the full previous month for a past month).
 */
export function ThisMonthCard({
  view,
  original = false,
}: {
  view: InsightsView;
  original?: boolean;
}) {
  const { colors } = useTheme();
  const { t, language } = useT();
  // Flow 8 E · Original: one currency at a time, chosen with the chips.
  const currency = useOriginalCurrency(view.original.currencies);
  const zero = (code: string) => ({
    income: money(0, code as CurrencyCode),
    expenses: money(0, code as CurrencyCode),
    net: money(0, code as CurrencyCode),
    approximate: false,
  });
  const totals = original && currency ? view.original.totals[currency]! : view.totals;
  const previousTotals =
    original && currency
      ? view.original.previousTotals
        ? (view.original.previousTotals[currency] ?? zero(currency))
        : null
      : view.previousTotals;
  const range = formatDayRange(view.period.from, view.period.to, language);
  const empty = totals.income.amountMinor === 0 && totals.expenses.amountMinor === 0;
  const open = (kind: 'income' | 'expense' | 'net') =>
    router.push({ pathname: '/insights/entries', params: { month: view.period.from, kind } });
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
          {original && <CurrencyChips currencies={view.original.currencies} />}
          <View style={styles.tiles}>
            <Tile
              label={t('insights.income')}
              value={totals.income}
              previous={previousTotals?.income ?? null}
              tone="income"
              onPress={() => open('income')}
              testID="insights-income"
            />
            <Tile
              label={t('insights.expenses')}
              value={{ ...totals.expenses, amountMinor: -totals.expenses.amountMinor }}
              previous={previousTotals?.expenses ?? null}
              raw={totals.expenses}
              tone="expense"
              onPress={() => open('expense')}
              testID="insights-expenses"
            />
            <Tile
              label={t('insights.net')}
              value={totals.net}
              previous={previousTotals?.net ?? null}
              onPress={() => open('net')}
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
  onPress: () => void;
  testID: string;
};

function Tile({ label, value, previous, raw, tone, onPress, testID }: TileProps) {
  const { colors } = useTheme();
  const changeCopy = useChangeCopy();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.fieldBg },
        pressed && styles.pressed,
      ]}
      testID={testID}
    >
      <Text style={[typography.label, { color: colors.textSecondary }]}>{label}</Text>
      <AmountText value={value} size="tile" sign="exceptZero" tone={tone} />
      <Text style={[typography.code, { color: colors.textSecondary }]}>
        {changeCopy(raw ?? value, previous)}
      </Text>
    </Pressable>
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
  pressed: {
    opacity: 0.6,
  },
});
