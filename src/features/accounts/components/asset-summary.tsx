import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { TransactionKind } from '@/domain/ledger';
import type { AssetView } from '@/domain/ports';
import { daysBetween } from '@/domain/time';
import { formatDay, formatDayMonth, formatRatePercent } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  Button,
  CategoryIcon,
  Icon,
  ListDivider,
  StepChart,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { AccountAction } from './account-action';

/** What each step of the value history was (the rest only appear as how it started). */
const STEP_LABEL: Partial<
  Record<
    TransactionKind,
    | 'assets.stepBought'
    | 'assets.stepRevalued'
    | 'assets.stepSold'
    | 'lending.stepLent'
    | 'lending.stepRepayment'
  >
> = {
  asset_purchase: 'assets.stepBought',
  revaluation: 'assets.stepRevalued',
  asset_sale: 'assets.stepSold',
  lending: 'lending.stepLent',
  lending_repayment: 'lending.stepRepayment',
};
/** Steps whose change is worth showing beside the value after them. */
const SHOW_CHANGE = new Set<TransactionKind>(['revaluation', 'lending', 'lending_repayment']);

/** Since purchase in whole percent, as in the Flow 5 G mock: −22 %. */
const wholePercent = (share: number) => {
  const rounded = Math.round(share * 100);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} %`;
};

type AssetSummaryProps = {
  view: AssetView;
  onMore: () => void;
  /** Money lent, fully repaid: Archive (Flow 5 G). */
  onArchive: () => void;
};

/** Flow 5 G: What is it worth (my estimate)? Value, since purchase, history, linked loan, actions. */
export function AssetSummary({ view, onMore, onArchive }: AssetSummaryProps) {
  const { formatAmount, formatWholeAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const { account, value, sale } = view;
  const terms = account.assetTerms;
  const loan = useObservable(services.ledger.loan(terms?.linkedLoanId ?? ''));
  const kind = terms ? t(`assets.kind_${terms.kind}`) : t('pickers.accountType.asset');
  const price = terms?.purchasePrice ?? null;
  // Since purchase compares what it was worth before a sale, not the 0 after it.
  const worth = sale
    ? (view.history.find((c) => c.kind !== 'asset_sale')?.valueAfter ?? value)
    : value;
  const change =
    price && price.amountMinor > 0
      ? (worth.amountMinor - price.amountMinor) / price.amountMinor
      : null;
  const estimate = view.lastRevaluedOn
    ? t('assets.estimateRevalued', { date: formatDayMonth(view.lastRevaluedOn, language) })
    : terms?.acquiredOn
      ? t('assets.estimate', { date: formatDayMonth(terms.acquiredOn, language) })
      : t('assets.estimateNoDate');
  const lending = terms?.lending ?? null;
  const repaid = !!lending && value.amountMinor <= 0;
  const subtitle = lending
    ? t(lending.annualRate ? 'lending.subtitleRate' : 'lending.subtitle', {
        borrower: lending.borrower,
        rate: lending.annualRate ? formatRatePercent(lending.annualRate) : '',
      })
    : `${kind} · ${account.currency}`;
  const open = (
    pathname:
      | '/account/revalue-asset'
      | '/account/sell-asset'
      | '/account/repayment'
      | '/account/lend-more',
  ) => router.push({ pathname, params: { id: account.id } });
  const steps = [...view.history].reverse();
  const first = steps[0];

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
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{subtitle}</Text>
        </View>
      </View>
      <View style={styles.value}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>
          {t(lending ? 'lending.stillOwed' : 'assets.value')}
        </Text>
        <AmountText
          value={value}
          size="hero"
          sign="negativeOnly"
          colored={false}
          code="after"
          testID="asset-value"
        />
        {!sale && !lending && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{estimate}</Text>
        )}
        {lending?.expectedRepaymentOn && !repaid && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('lending.expectedOn', { date: formatDay(lending.expectedRepaymentOn, language) })}
          </Text>
        )}
      </View>

      {lending ? (
        repaid ? (
          <Surface testID="lending-repaid">
            <View style={styles.soldHead}>
              <Icon name="circle-check" size={18} color={colors.income} />
              <Text style={[typography.headline, { color: colors.textPrimary }]}>
                {t('lending.repaid', { borrower: lending.borrower })}
              </Text>
            </View>
            {!account.archived && (
              <Button
                label={t('lending.archive')}
                icon="archive"
                variant="secondary"
                onPress={onArchive}
                testID="lending-archive"
              />
            )}
          </Surface>
        ) : (
          <View style={styles.actions}>
            <AccountAction
              icon="arrow-down-left"
              label={t('lending.repayment')}
              onPress={() => open('/account/repayment')}
              testID="lending-repayment"
            />
            <AccountAction
              icon="arrow-up-right"
              label={t('lending.lendMore')}
              onPress={() => open('/account/lend-more')}
              testID="lending-more"
            />
            <AccountAction
              icon="ellipsis"
              label={t('invest.more')}
              onPress={onMore}
              testID="account-more"
            />
          </View>
        )
      ) : sale ? (
        <Surface testID="asset-sold">
          <View style={styles.soldHead}>
            <Icon name="circle-check" size={18} color={colors.income} />
            <Text style={[typography.headline, { color: colors.textPrimary }]}>
              {sale.into
                ? t('assets.soldOn', {
                    date: formatDayMonth(sale.occurredOn, language),
                    amount: `${sale.received.currency} ${formatAmount(sale.received, 'negativeOnly')}`,
                  })
                : t('assets.closedOn', { date: formatDayMonth(sale.occurredOn, language) })}
            </Text>
          </View>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {[
              sale.into && t('assets.into', { name: sale.into.name }),
              sale.difference.amountMinor !== 0 &&
                t('assets.difference', { amount: formatAmount(sale.difference, 'exceptZero') }),
              t('assets.archivedNote'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Surface>
      ) : (
        <View style={styles.actions}>
          <AccountAction
            icon="refresh-cw"
            label={t('invest.revalue')}
            onPress={() => open('/account/revalue-asset')}
            testID="asset-revalue"
          />
          <AccountAction
            icon="circle-dollar-sign"
            label={t('assets.sell')}
            onPress={() => open('/account/sell-asset')}
            testID="asset-sell"
          />
          <AccountAction
            icon="ellipsis"
            label={t('invest.more')}
            onPress={onMore}
            testID="account-more"
          />
        </View>
      )}

      {price && (
        <Surface testID="asset-since">
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {t('assets.sincePurchase')}
          </Text>
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {t('assets.boughtFor', {
              amount: formatWholeAmount(price),
              change: change === null ? '' : wholePercent(change),
            })}
          </Text>
        </Surface>
      )}

      {view.lending && (
        <Surface testID="lending-totals">
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {t('lending.totals', {
              lent: formatAmount(view.lending.lent, 'negativeOnly'),
              repaid: formatAmount(view.lending.repaid, 'negativeOnly'),
            })}
          </Text>
          {view.lending.interest.amountMinor > 0 && (
            <Text style={[typography.subhead, { color: colors.income }]}>
              {t('lending.interestReceived', {
                amount: formatAmount(view.lending.interest, 'negativeOnly'),
              })}
            </Text>
          )}
        </Surface>
      )}

      {view.history.length > 0 && (
        <Surface padded={false} testID="asset-history">
          <View style={styles.cardHead}>
            <Text style={[typography.headline, styles.flex, { color: colors.textPrimary }]}>
              {t('assets.history')}
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('invest.neverInNet')}
            </Text>
          </View>
          {steps.length > 1 && first && (
            <View style={styles.chart}>
              <StepChart
                points={steps.map((c) => ({
                  x: daysBetween(first.occurredOn, c.occurredOn),
                  y: c.valueAfter.amountMinor,
                }))}
                accessibilityLabel={t('assets.chartA11y', {
                  from: formatAmount(first.valueAfter, 'negativeOnly'),
                  to: formatAmount(steps.at(-1)!.valueAfter, 'negativeOnly'),
                })}
                testID="asset-chart"
              />
            </View>
          )}
          {view.history.map((c, index) => (
            <Fragment key={c.id}>
              {index > 0 && <ListDivider inset={spacing.gutter} />}
              <View style={styles.row} accessible testID={`asset-history-${index}`}>
                <View style={styles.flex}>
                  <Text style={[typography.body, { color: colors.textPrimary }]}>
                    {c.note || t(STEP_LABEL[c.kind] ?? 'assets.stepOpening')}
                  </Text>
                  <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                    {formatDay(c.occurredOn, language)}
                  </Text>
                </View>
                <View style={styles.right}>
                  <AmountText value={c.valueAfter} sign="negativeOnly" colored={false} />
                  {SHOW_CHANGE.has(c.kind) && <AmountText value={c.difference} sign="exceptZero" />}
                </View>
              </View>
            </Fragment>
          ))}
        </Surface>
      )}

      {loan && (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/accounts/[id]', params: { id: loan.account.id } })
          }
          style={({ pressed }) => [
            styles.link,
            { backgroundColor: colors.surface },
            pressed && styles.pressed,
          ]}
          testID="asset-linked-loan"
        >
          <CategoryIcon icon={loan.account.icon} color={loan.account.color} size="small" />
          <View style={styles.flex}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('assets.linkedLoan')}
            </Text>
            <Text style={[typography.body, { color: colors.textPrimary }]}>
              {t('assets.loanLeft', {
                name: loan.account.name,
                amount: formatAmount(loan.owed, 'negativeOnly'),
              })}
            </Text>
          </View>
          <Icon name="chevron-right" size={16} color={colors.textTertiary} />
        </Pressable>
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
  soldHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  chart: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  right: {
    alignItems: 'flex-end',
    gap: 2,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  pressed: {
    opacity: 0.6,
  },
});
