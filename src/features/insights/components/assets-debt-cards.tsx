import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AccountGroupKey } from '@/domain/finance';
import { type Money, money } from '@/domain/money';
import type { InsightsView } from '@/domain/ports';
import { formatDayMonth, spokenAmount } from '@/shared/format';
import { useAmountsMasked, useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { AmountText, Icon, type IconName, SegmentBar, spacing, typography, useTheme } from '@/ui';

import { InsightsCard } from './card';
import { Amounts, originalTotals } from './original';

const subtotal = (view: InsightsView, key: AccountGroupKey): Money =>
  view.netWorth.groups.find((g) => g.key === key)?.subtotal ??
  money(0, view.netWorth.total.currency);
const count = (view: InsightsView, key: AccountGroupKey) =>
  view.netWorth.groups.find((g) => g.key === key)?.rows.length ?? 0;
const toAccounts = () => router.navigate('/accounts' as Href);

/** Flow 8 A · Assets: Liquid · Investments · Other assets as one bar and three rows. */
export function AssetsCard({ view, original = false }: { view: InsightsView; original?: boolean }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const masked = useAmountsMasked();
  const { formatAmount } = useMaskedAmounts();
  const liquid = subtotal(view, 'cash_bank');
  const investments = subtotal(view, 'investments');
  const other = subtotal(view, 'assets');
  const total = view.netWorth.assets;
  const pct = (part: Money) =>
    total.amountMinor > 0 ? Math.round((part.amountMinor / total.amountMinor) * 100) : 0;
  const { unrealized, realizedThisYear } = view.investments;
  const gains =
    unrealized !== null
      ? t('insights.gains', {
          unrealized: formatAmount(unrealized, 'exceptZero'),
          realized: formatAmount(realizedThisYear, 'exceptZero'),
        })
      : t('insights.realizedOnly', { realized: formatAmount(realizedThisYear, 'exceptZero') });
  return (
    <InsightsCard
      title={t('insights.assets')}
      right={
        original ? (
          <Amounts values={originalTotals(view, 'assets')} />
        ) : (
          <AmountText value={total} size="row" sign="negativeOnly" />
        )
      }
      testID="insights-assets"
    >
      <SegmentBar
        segments={[
          { share: liquid.amountMinor, color: colors.chartLiquid },
          { share: investments.amountMinor, color: colors.chartInvest },
          { share: other.amountMinor, color: colors.chartOther },
        ]}
        accessibilityLabel={t('insights.assetsA11y', {
          amount: masked ? t('amount.hidden') : spokenAmount(total, language),
          liquid: pct(liquid),
          investments: pct(investments),
          other: pct(other),
        })}
        testID="insights-assets-bar"
      />
      <Row
        dot={colors.chartLiquid}
        title={t('insights.liquid')}
        hint={t('insights.liquidHint', { count: count(view, 'cash_bank') })}
        value={original ? originalTotals(view, 'assets', ['cash_bank']) : liquid}
        onPress={toAccounts}
        testID="insights-liquid"
      />
      <Row
        dot={colors.chartInvest}
        title={t('insights.investments')}
        hint={gains}
        hintColor={colors.accent}
        value={original ? originalTotals(view, 'assets', ['investments']) : investments}
        onPress={toAccounts}
        testID="insights-investments"
      />
      <Row
        dot={colors.chartOther}
        title={t('insights.otherAssets')}
        hint={t('insights.otherHint')}
        value={original ? originalTotals(view, 'assets', ['assets']) : other}
        onPress={toAccounts}
        testID="insights-other"
      />
    </InsightsCard>
  );
}

/** Flow 8 A · Debt: credit cards (To pay as the hint) and loans (remaining principal). */
export function DebtCard({ view, original = false }: { view: InsightsView; original?: boolean }) {
  const { t, language } = useT();
  const { formatAmount } = useMaskedAmounts();
  const { cards } = view;
  const cardHint = !view.isCurrent
    ? t('insights.cardsBalanceAt', { day: formatDayMonth(view.period.to, language) })
    : cards.toPay && cards.toPay.amountMinor > 0 && cards.dueOn
      ? t('insights.cardsToPay', {
          amount: formatAmount(cards.toPay, 'negativeOnly'),
          day: formatDayMonth(cards.dueOn, language),
        })
      : t('insights.cardsNothing');
  const hasCards = count(view, 'credit_cards') > 0;
  const hasLoans = count(view, 'loans') > 0;
  if (!hasCards && !hasLoans) return null;
  return (
    <InsightsCard
      title={t('insights.debt')}
      right={
        original ? (
          <Amounts values={originalTotals(view, 'debt')} />
        ) : (
          <AmountText value={view.netWorth.debt} size="row" sign="negativeOnly" />
        )
      }
      testID="insights-debt"
    >
      {hasCards && (
        <Row
          icon="credit-card"
          title={t('insights.cards')}
          hint={cardHint}
          value={
            original
              ? originalTotals(view, 'debt', ['credit_cards'])
              : subtotal(view, 'credit_cards')
          }
          onPress={toAccounts}
          testID="insights-cards"
        />
      )}
      {hasLoans && (
        <Row
          icon="landmark"
          title={t('insights.loans')}
          hint={t('insights.loansHint')}
          value={original ? originalTotals(view, 'debt', ['loans']) : subtotal(view, 'loans')}
          onPress={toAccounts}
          testID="insights-loans"
        />
      )}
    </InsightsCard>
  );
}

type RowProps = {
  dot?: string;
  icon?: IconName;
  title: string;
  hint: string;
  hintColor?: string;
  /** One amount, or one per currency (Original). */
  value: Money | readonly Money[];
  onPress: () => void;
  testID: string;
};

function Row({ dot, icon, title, hint, hintColor, value, onPress, testID }: RowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={testID}
    >
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      {icon && (
        <View style={[styles.icon, { backgroundColor: colors.fieldBg }]}>
          <Icon name={icon} size={15} color={colors.textSecondary} />
        </View>
      )}
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[typography.subhead, { color: hintColor ?? colors.textSecondary }]}>
          {hint}
        </Text>
      </View>
      {Array.isArray(value) ? (
        <Amounts values={value} />
      ) : (
        <AmountText value={value as Money} size="row" sign="negativeOnly" />
      )}
      <Icon name="chevron-right" size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
  },
  pressed: {
    opacity: 0.6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  flex: {
    flex: 1,
  },
});
