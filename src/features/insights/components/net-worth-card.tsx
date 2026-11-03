import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { shiftMonth } from '@/domain/insights';
import type { InsightsView } from '@/domain/ports';
import { type Money, money } from '@/domain/money';
import {
  formatDayMonth,
  formatMonth,
  formatMonthYear,
  formatPercent,
  spokenAmount,
} from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { AmountText, Icon, Sparkline, radius, spacing, typography, useTheme } from '@/ui';

import { InsightsCard } from './card';
import { Amounts, originalTotals } from './original';

/**
 * Flow 8 A · Net worth at the period end, its change since last month, the 12-month sparkline
 * (touch and drag shows a month-end value) and the Assets / Debt tiles.
 */
export function NetWorthCard({
  view,
  original = false,
}: {
  view: InsightsView;
  original?: boolean;
}) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { formatAmount, masked } = useMaskedAmounts();
  const [selected, setSelected] = useState<number | null>(null);
  const { netWorth, history, previousNetWorth } = view;
  const total = netWorth.total;
  const change: Money | null = previousNetWorth
    ? money(total.amountMinor - previousNetWorth.amountMinor, total.currency)
    : null;
  const percent =
    change && previousNetWorth && previousNetWorth.amountMinor !== 0
      ? change.amountMinor / Math.abs(previousNetWorth.amountMinor)
      : null;
  const chip = !change
    ? `— ${t('insights.firstMonthTag')}`
    : t(view.isCurrent ? 'insights.changeThisMonth' : 'insights.changeVsMonth', {
        amount: formatAmount(change, 'exceptZero'),
        percent: masked ? '•••' : percent === null ? '—' : formatPercent(percent, true),
        month: formatMonth(shiftMonth(view.period.from, -1), language),
      });
  const point = selected === null ? null : history[selected];
  const up = !change || change.amountMinor >= 0;
  const atDay = !view.isCurrent ? (
    <Text style={[typography.subhead, { color: colors.textSecondary }]}>
      {t('insights.atDay', { day: formatDayMonth(view.period.to, language) })}
    </Text>
  ) : undefined;

  // Flow 8 E · Original: each currency on its own line, no converted total or sparkline.
  if (original) {
    return (
      <InsightsCard title={t('insights.netWorth')} right={atDay} testID="insights-net-worth">
        <View style={styles.original}>
          <Amounts
            values={originalTotals(view, 'all')}
            size="tile"
            testID="insights-net-worth-original"
          />
        </View>
        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('insights.assets')}
            </Text>
            <Amounts values={originalTotals(view, 'assets')} />
          </View>
          <View style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('insights.debt')}
            </Text>
            <Amounts values={originalTotals(view, 'debt')} />
          </View>
        </View>
      </InsightsCard>
    );
  }

  return (
    <InsightsCard title={t('insights.netWorth')} right={atDay} testID="insights-net-worth">
      <AmountText
        value={total}
        size="hero"
        colored={false}
        sign="negativeOnly"
        code="after"
        testID="insights-net-worth-value"
      />
      <View
        style={[
          styles.chip,
          {
            backgroundColor: point
              ? colors.textPrimary
              : change
                ? up
                  ? colors.accentSoft
                  : colors.expenseSoft
                : colors.fieldBg,
          },
        ]}
        testID="insights-net-worth-change"
      >
        {point ? (
          <Text style={[typography.badge, { color: colors.surface }]}>
            {t('insights.monthEnd', {
              amount: formatAmount(point.total, 'negativeOnly'),
              day: formatDayMonth(point.day, language),
            })}
          </Text>
        ) : (
          <>
            {change && (
              <Icon
                name={up ? 'arrow-up-right' : 'arrow-down-left'}
                size={12}
                color={up ? colors.accent : colors.expense}
              />
            )}
            <Text
              style={[
                typography.badge,
                { color: change ? (up ? colors.accent : colors.expense) : colors.textSecondary },
              ]}
            >
              {chip}
            </Text>
          </>
        )}
      </View>
      <Sparkline
        values={history.map((p) => p.total.amountMinor)}
        firstLabel={
          history.length > 1
            ? formatMonthYear(history[0]!.day, language)
            : t('insights.historyFrom')
        }
        lastLabel={formatMonthYear(history.at(-1)!.day, language)}
        selected={selected}
        onSelect={setSelected}
        accessibilityLabel={t('insights.netWorthA11y', {
          amount: masked ? t('amount.hidden') : spokenAmount(total, language),
          change: chip,
          first: masked ? '' : spokenAmount(history[0]!.total, language),
          last: masked ? '' : spokenAmount(total, language),
        })}
        testID="insights-sparkline"
      />
      <View style={styles.tiles}>
        <Tile label={t('insights.assets')} value={netWorth.assets} />
        <Tile label={t('insights.debt')} value={netWorth.debt} />
      </View>
    </InsightsCard>
  );
}

function Tile({ label, value }: { label: string; value: Money }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{label}</Text>
      <AmountText value={value} size="tile" sign="negativeOnly" />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  original: {
    alignItems: 'flex-start',
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.field,
  },
});
