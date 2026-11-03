import { router } from 'expo-router';
import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { averageCost } from '@/domain/finance';
import type { InvestmentView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { formatDay, formatDayMonth, formatDecimal, formatQuantity } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import {
  AmountText,
  CategoryIcon,
  ListDivider,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { AccountAction } from './account-action';

type InvestmentSummaryProps = {
  view: InvestmentView;
  /** "≈ MXN 339,465.00" for a foreign account, from the screen's cached rate. */
  rateLine: string | null;
  onMore: () => void;
};

/** Signed percent with one decimal: +10.9 %. */
export const percentText = (share: number) =>
  `${share > 0 ? '+' : share < 0 ? '−' : ''}${Math.abs(share * 100).toFixed(1)} %`;

/** Flow 5 F: What is it worth, and am I up or down? Value, gain since cost, holdings or history. */
export function InvestmentSummary({ view, rateLine, onMore }: InvestmentSummaryProps) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const { account, gain } = view;
  const holdingsMode = view.trackBy === 'holdings';
  const base = [account.institution, account.currency].filter(Boolean).join(' · ');
  const tone =
    gain.amountMinor > 0
      ? colors.income
      : gain.amountMinor < 0
        ? colors.expense
        : colors.textSecondary;
  const open = (pathname: '/account/buy' | '/account/sell' | '/account/revalue') =>
    router.push({ pathname, params: { id: account.id } });
  const move = (mode: 'add' | 'withdraw') =>
    router.push({ pathname: '/account/move', params: { id: account.id, mode } });
  const latestPrice = view.holdings.reduce<LocalDate | null>(
    (latest, h) => (!latest || h.pricedOn > latest ? h.pricedOn : latest),
    null,
  );

  return (
    <View style={styles.summary}>
      <View style={styles.header}>
        <CategoryIcon icon={account.icon} color={account.color} />
        <View style={styles.flex}>
          <Text
            accessibilityRole="header"
            style={[typography.title, { color: colors.textPrimary }]}
          >
            {account.name}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {holdingsMode ? base : t('invest.subtitleTotal', { base })}
          </Text>
        </View>
      </View>
      <View style={styles.value}>
        <AmountText
          value={view.value}
          size="hero"
          sign="negativeOnly"
          colored={false}
          code="after"
          testID="investment-value"
        />
        {rateLine && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{rateLine}</Text>
        )}
        {view.gainShare !== null && (
          <Text
            style={[typography.subhead, { color: tone, fontWeight: '700' }]}
            testID="investment-gain"
          >
            {t('invest.sinceCost', {
              amount: formatAmount(gain, 'exceptZero'),
              percent: percentText(view.gainShare),
            })}
          </Text>
        )}
        {view.lastRevaluedOn && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('invest.revaluedOn', { date: formatDayMonth(view.lastRevaluedOn, language) })}
          </Text>
        )}
      </View>

      <View style={styles.actions}>
        {holdingsMode ? (
          <>
            <AccountAction
              icon="shopping-cart"
              label={t('invest.buy')}
              onPress={() => open('/account/buy')}
              testID="investment-buy"
            />
            {view.holdings.length > 0 && (
              <AccountAction
                icon="circle-dollar-sign"
                label={t('invest.sell')}
                onPress={() => open('/account/sell')}
                testID="investment-sell"
              />
            )}
          </>
        ) : (
          <>
            <AccountAction
              icon="arrow-down-left"
              label={t('invest.addMoney')}
              onPress={() => move('add')}
              testID="investment-add-money"
            />
            <AccountAction
              icon="arrow-up-right"
              label={t('invest.withdraw')}
              onPress={() => move('withdraw')}
              testID="investment-withdraw"
            />
          </>
        )}
        <AccountAction
          icon="refresh-cw"
          label={t('invest.revalue')}
          onPress={() => open('/account/revalue')}
          testID="investment-revalue"
        />
        <AccountAction
          icon="ellipsis"
          label={t('invest.more')}
          onPress={onMore}
          testID="account-more"
        />
      </View>

      {holdingsMode ? (
        <Surface padded={false} testID="investment-holdings">
          <View style={styles.cardHead}>
            <Text style={[typography.headline, styles.flex, { color: colors.textPrimary }]}>
              {t('invest.holdings')}
            </Text>
            {latestPrice && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('invest.pricesOn', { date: formatDayMonth(latestPrice, language) })}
              </Text>
            )}
          </View>
          {view.holdings.length === 0 && (
            <Text style={[typography.body, styles.pad, { color: colors.textSecondary }]}>
              {t('invest.noHoldings')}
            </Text>
          )}
          {view.holdings.map((h, index) => {
            const share = h.costMinor > 0 ? h.gain.amountMinor / h.costMinor : 0;
            return (
              <Fragment key={h.symbol}>
                {index > 0 && <ListDivider inset={spacing.gutter} />}
                <View style={styles.row} accessible testID={`holding-${h.symbol}`}>
                  <View style={[styles.ticker, { backgroundColor: colors.accentSoft }]}>
                    <Text
                      style={[typography.code, { color: colors.accent }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {h.symbol}
                    </Text>
                  </View>
                  <View style={styles.flex}>
                    <Text style={[typography.body, { color: colors.textPrimary }]}>{h.symbol}</Text>
                    <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                      {t('invest.holdingLine', {
                        quantity: formatQuantity(h.quantity),
                        cost: formatDecimal(averageCost(h, account.currency)),
                        price: formatDecimal(h.price),
                      })}
                    </Text>
                  </View>
                  <View style={styles.right}>
                    <AmountText value={h.value} sign="negativeOnly" colored={false} />
                    <Text
                      style={[
                        typography.subhead,
                        { color: h.gain.amountMinor >= 0 ? colors.income : colors.expense },
                      ]}
                    >
                      {t('invest.holdingGain', {
                        amount: formatAmount(h.gain, 'exceptZero'),
                        percent: percentText(share),
                      })}
                    </Text>
                  </View>
                </View>
              </Fragment>
            );
          })}
          <ListDivider inset={spacing.gutter} />
          <View style={styles.row} accessible testID="investment-cash">
            <CategoryIcon icon="banknote" color="gray" size="small" />
            <View style={styles.flex}>
              <Text style={[typography.body, { color: colors.textPrimary }]}>
                {t('invest.cashRow')}
              </Text>
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('invest.cashHint')}
              </Text>
            </View>
            <AmountText value={view.cash} sign="negativeOnly" colored={false} />
          </View>
        </Surface>
      ) : (
        <Surface padded={false} testID="investment-revaluations">
          <View style={styles.cardHead}>
            <Text style={[typography.headline, styles.flex, { color: colors.textPrimary }]}>
              {t('invest.revaluations')}
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('invest.neverInNet')}
            </Text>
          </View>
          {view.revaluations.length === 0 && (
            <Text style={[typography.body, styles.pad, { color: colors.textSecondary }]}>
              {t('invest.noRevaluations')}
            </Text>
          )}
          {view.revaluations.map((r, index) => (
            <Fragment key={r.id}>
              {index > 0 && <ListDivider inset={spacing.gutter} />}
              <View style={styles.row} accessible>
                <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
                  {formatDay(r.occurredOn, language)}
                </Text>
                <AmountText value={r.valueAfter} sign="negativeOnly" colored={false} />
                <AmountText value={r.difference} sign="exceptZero" />
              </View>
            </Fragment>
          ))}
        </Surface>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.xl,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  value: {
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  pad: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  ticker: {
    width: 44,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderRadius: radius.tileSmall,
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
  },
});
