import { StyleSheet, Text, View } from 'react-native';

import type { NetWorthRow } from '@/domain/finance';
import { formatDayMonth } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useServices } from '@/di';
import type { Money } from '@/domain/money';
import { useObservable } from '@/shared/use-observable';

import { percentText } from './investment-summary';
import {
  AmountText,
  CategoryIcon,
  DueBadge,
  ListRow,
  radius,
  spacing,
  tileSize,
  typography,
  useTheme,
} from '@/ui';

/** One account on the Accounts tab (Flow 5 A): icon, name, type · currency, balance. */
type AccountRowProps = {
  row: NetWorthRow;
  onPress?: () => void;
  /** VoiceOver Move up / Move down (drag does the same). */
  onMove?: (step: -1 | 1) => void;
};

export function AccountRow({ row, onPress, onMove }: AccountRowProps) {
  const { formatAmount, formatWholeAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const { account, balance, inBase } = row;
  const isCard = account.type === 'credit_card';
  const terms = account.cardTerms;
  const subtitle = isCard
    ? [
        terms?.last4 && `•••• ${terms.last4}`,
        terms?.creditLimit && t('accounts.limit', { amount: formatWholeAmount(terms.creditLimit) }),
      ]
        .filter(Boolean)
        .join(' · ') || t('pickers.accountType.credit_card')
    : `${t(`pickers.accountType.${account.type}`)} · ${account.currency}`;
  const foreign = inBase && inBase.currency !== balance.currency && balance.amountMinor !== 0;
  const services = useServices();
  const card = useObservable(services.ledger.cardStatus(account.id, services.calendar.today()));
  const loan = useObservable(services.ledger.loan(account.id));
  // Loans (Flow 5 A): 36 of 60 left · next 15 Nov.
  const loanLine = loan
    ? loan.owed.amountMinor <= 0
      ? t('loans.paidOff')
      : loan.next
        ? // "of 60" only while the plan still adds up to the total (an extra payment shortens it).
          loan.terms.totalPayments && loan.paid + loan.left === loan.terms.totalPayments
          ? t('loans.row', {
              left: loan.left,
              total: loan.terms.totalPayments,
              date: formatDayMonth(loan.next.occurredOn, language),
            })
          : t('loans.rowNoTotal', {
              left: loan.left,
              date: formatDayMonth(loan.next.occurredOn, language),
            })
        : t('loans.rowNoPlan', { currency: account.currency })
    : null;

  // Assets (Flow 5 A): Vehicle · revalued 3 Oct (bought 19 Oct until the first revaluation).
  const asset = account.assetTerms;
  const assetView = useObservable(services.ledger.asset(account.id));
  const assetKind = asset ? t(`assets.kind_${asset.kind}`) : '';
  const assetLine = !asset
    ? null
    : asset.lending
      ? t('lending.subtitle', { borrower: asset.lending.borrower })
      : assetView?.lastRevaluedOn
        ? t('assets.rowRevalued', {
            kind: assetKind,
            date: formatDayMonth(assetView.lastRevaluedOn, language),
          })
        : asset.acquiredOn
          ? t('assets.row', { kind: assetKind, date: formatDayMonth(asset.acquiredOn, language) })
          : t('assets.rowNoDate', { kind: assetKind, currency: account.currency });

  // Investments (Flow 5 A): Revalued 3 Oct · +4.2 %.
  const investment = useObservable(services.ledger.investment(account.id));
  const investmentLine =
    investment?.lastRevaluedOn && investment.gainShare !== null
      ? t('invest.rowRevalued', {
          date: formatDayMonth(investment.lastRevaluedOn, language),
          percent: percentText(investment.gainShare),
        })
      : null;

  const content = (
    <ListRow
      title={account.name}
      subtitle={loanLine ?? assetLine ?? investmentLine ?? subtitle}
      leading={<CategoryIcon icon={account.icon} color={account.color} />}
      trailing={
        <View style={styles.amount}>
          <AmountText value={balance} sign="negativeOnly" colored={balance.amountMinor < 0} />
          <Text style={[typography.code, { color: colors.textTertiary }]}>
            {(isCard || loan) && balance.amountMinor < 0
              ? t('accounts.owed').toUpperCase()
              : account.currency}
          </Text>
          {foreign && (
            <Text style={[typography.code, { color: colors.textTertiary }]}>
              {t('accounts.inBase', {
                amount: `${inBase.currency} ${formatAmount(inBase, 'negativeOnly')}`,
              })}
            </Text>
          )}
        </View>
      }
      onPress={onPress}
      accessibilityActions={
        onMove
          ? [
              { name: 'moveUp', label: t('categories.moveUp') },
              { name: 'moveDown', label: t('categories.moveDown') },
            ]
          : undefined
      }
      onAccessibilityAction={(e) => onMove?.(e.nativeEvent.actionName === 'moveUp' ? -1 : 1)}
      badges={card ? <DueBadge badge={card.badge} daysLeft={card.daysLeft} /> : undefined}
      testID={`account-row-${account.name}`}
    />
  );
  if (!card) return content;
  // Card rows add To pay · Cycle spend · Available (Flow 5 A).
  return (
    <View>
      {content}
      <View style={styles.strip}>
        <StripTile label={t('cards.toPay')} value={card.toPay} />
        <StripTile label={t('cards.cycleSpend')} value={card.cycle.spend} />
        {card.available && (
          <StripTile label={t('cards.available')} value={card.available} colored />
        )}
      </View>
    </View>
  );
}

function StripTile({
  label,
  value,
  colored = false,
}: {
  label: string;
  value: Money;
  colored?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>{label}</Text>
      <AmountText value={value} size="tile" sign="negativeOnly" colored={colored} />
    </View>
  );
}

const styles = StyleSheet.create({
  amount: {
    alignItems: 'flex-end',
  },
  strip: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingLeft: spacing.gutter * 2 + tileSize.large,
    paddingRight: spacing.gutter,
    paddingBottom: spacing.xl,
  },
  tile: {
    flex: 1,
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.field,
  },
});
