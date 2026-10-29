import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { type Money, negate } from '@/domain/money';
import { formatDayRange, spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AmountText, Icon, Surface, radius, spacing, typography, useTheme } from '@/ui';

import { useLedgerDay } from '../hooks/use-ledger-day';

/** R8: income − expenses from the 1st of the month to the selected day, in MXN. Tap → Insights. */
export function NetBalanceCard() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { ledger } = useServices();
  const { day } = useLedgerDay();
  const totals = useObservable(ledger.monthToDate(day));
  const hidden = useHideAmounts((s) => s.hidden);
  if (!totals) return <Surface>{null}</Surface>;

  const range = formatDayRange(totals.from, totals.to, language);
  const a11yAmount = hidden ? t('amount.hidden') : spokenAmount(totals.net, language);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('ledger.netBalanceA11y', { range, amount: a11yAmount })}
      accessibilityHint={totals.approximate ? t('ledger.approximate') : undefined}
      onPress={() => router.navigate('/insights')}
      testID="net-balance"
    >
      <Surface>
        <View style={styles.top}>
          <View style={styles.label}>
            <Text style={[typography.label, styles.caption, { color: colors.textSecondary }]}>
              {t('ledger.netBalance')}
            </Text>
            <Text style={[styles.range, { color: colors.textTertiary }]}>{range}</Text>
          </View>
          <View style={styles.link}>
            <Text style={[styles.linkLabel, { color: colors.accent }]}>{t('ledger.insights')}</Text>
            <Icon name="chevron-right" size={16} color={colors.accent} />
          </View>
        </View>
        <View style={styles.value}>
          {totals.approximate && (
            <Text style={[typography.amountHero, { color: colors.textSecondary }]}>≈</Text>
          )}
          <AmountText
            value={totals.net}
            size="hero"
            colored={false}
            code="after"
            testID="net-balance-value"
          />
        </View>
        <View style={styles.split}>
          <Tile
            label={t('ledger.income')}
            icon="arrow-down-left"
            color={colors.income}
            value={totals.income}
          />
          <Tile
            label={t('ledger.expenses')}
            icon="arrow-up-right"
            color={colors.expense}
            value={negate(totals.expenses)}
          />
        </View>
      </Surface>
    </Pressable>
  );
}

type TileProps = {
  label: string;
  icon: 'arrow-down-left' | 'arrow-up-right';
  color: string;
  value: Money;
};

function Tile({ label, icon, color, value }: TileProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
      <View style={styles.tileHead}>
        <Icon name={icon} size={14} color={color} />
        <Text style={[typography.label, styles.tileLabel, { color: colors.textSecondary }]}>
          {label}
        </Text>
      </View>
      <AmountText value={value} size="tile" />
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  caption: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  range: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  linkLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  value: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  split: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: spacing.xs,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tileLabel: {
    letterSpacing: 0.3,
  },
});
