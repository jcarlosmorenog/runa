import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { ActionSheetIOS, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { convert, displayRate, negate, orientRate } from '@/domain/money';
import { formatDayMonth, formatMonth } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  Icon,
  type IconName,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { AccountAction } from '../components/account-action';
import { CardSummary } from '../components/card-summary';
import { InvestmentSummary } from '../components/investment-summary';
import { AssetSummary } from '../components/asset-summary';
import { LoanSummary } from '../components/loan-summary';
import { useAccountActions } from '../hooks/use-account-actions';

type AccountDetailScreenProps = {
  accountId: string;
  /** The account's entries (Ledger feature), composed by the route. */
  activity: ReactNode;
};

/** Flow 5 C: How much do I have? Balance, quick-add actions, this month, then activity. */
export function AccountDetailScreen({ accountId, activity }: AccountDetailScreenProps) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const detail = useObservable(services.ledger.account(accountId));
  const month = useObservable(services.ledger.accountMonth(accountId, today));
  const code = detail?.account.currency ?? BASE_CURRENCY;
  const rate = useObservable(services.ledger.referenceRate(code, BASE_CURRENCY));
  const actions = useAccountActions(detail);
  const card = useObservable(services.ledger.cardStatus(accountId, today));
  const loan = useObservable(services.ledger.loan(accountId));
  const investment = useObservable(services.ledger.investment(accountId));
  const asset = useObservable(services.ledger.asset(accountId));
  if (!detail) return <View style={{ flex: 1, backgroundColor: colors.screenBg }} />;

  const { account, balance } = detail;
  const foreign = account.currency !== BASE_CURRENCY;
  const oriented = foreign && rate ? orientRate(rate, account.currency) : null;
  const subtitle = `${t(`pickers.accountType.${account.type}`)} · ${account.currency}`;

  const menuItems = loan
    ? loanMenu()
    : asset?.sale
      ? // Flow 5 G: a sold asset is archived; undoing the sale reopens it at its value.
        [{ label: t('assets.undoSale'), run: () => actions.undoSale(asset.sale!.id) }]
      : accountMenu();
  function accountMenu() {
    return [
      ...(actions.canEdit ? [{ label: t('accounts.menuEdit'), run: actions.edit }] : []),
      // Assets and investments change value by revaluation (Data model invariant 9), not an
      // adjustment; a holdings account moves its cash with Add money / Withdraw.
      ...(account.type === 'asset' || account.type === 'investment'
        ? []
        : [{ label: t('accounts.menuAdjust'), run: actions.adjust }]),
      ...(investment?.trackBy === 'holdings'
        ? [
            { label: t('invest.addMoney'), run: () => actions.moveMoney('add') },
            { label: t('invest.withdraw'), run: () => actions.moveMoney('withdraw') },
          ]
        : []),
      actions.hasEntries
        ? { label: t('accounts.menuArchive'), run: actions.archive, destructive: true }
        : { label: t('accounts.menuDelete'), run: actions.remove, destructive: true },
    ];
  }
  // Flow 5 E: Edit terms while something is owed; Archive only at 0; Delete before any payment.
  function loanMenu() {
    const paidOff = loan!.owed.amountMinor <= 0;
    const paymentsMade = loan!.paid > loan!.terms.paymentsBefore || loan!.extras.length > 0;
    return [
      ...(paidOff ? [] : [{ label: t('loans.menuEditTerms'), run: actions.editTerms }]),
      ...(paidOff
        ? [{ label: t('accounts.menuArchive'), run: actions.archive, destructive: true }]
        : paymentsMade
          ? []
          : [{ label: t('loans.menuDelete'), run: actions.removeLoan, destructive: true }]),
    ];
  }
  const showMenu = () => {
    const options = [...menuItems.map((m) => m.label), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: menuItems.at(-1)?.destructive ? menuItems.length - 1 : undefined,
      },
      (index) => menuItems[index]?.run(),
    );
  };

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu accessibilityLabel={t('accounts.moreA11y')} title="⋯">
          {menuItems.map((item) => (
            <Stack.Toolbar.MenuAction
              key={item.label}
              destructive={item.destructive}
              onPress={item.run}
            >
              {item.label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <ScrollView
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        testID="account-detail"
      >
        {loan ? (
          <LoanSummary view={loan} today={today} onArchive={actions.archive} />
        ) : investment ? (
          <InvestmentSummary
            view={investment}
            rateLine={
              oriented && balance.amountMinor !== 0
                ? t('accounts.rateLine', {
                    amount: `${BASE_CURRENCY} ${formatAmount(convert(balance, oriented), 'negativeOnly')}`,
                    rate: displayRate(oriented),
                  })
                : null
            }
            onMore={showMenu}
          />
        ) : asset ? (
          <AssetSummary view={asset} onMore={showMenu} onArchive={actions.archive} />
        ) : card ? (
          <CardSummary account={account} status={card} />
        ) : (
          <>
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
                  {subtitle}
                </Text>
              </View>
            </View>
            <View style={styles.balance}>
              <AmountText
                value={balance}
                size="hero"
                sign="negativeOnly"
                colored={balance.amountMinor < 0}
                code="after"
                testID="account-balance-value"
              />
              {oriented && balance.amountMinor !== 0 && (
                <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                  {t('accounts.rateLine', {
                    amount: `${BASE_CURRENCY} ${formatAmount(convert(balance, oriented), 'negativeOnly')}`,
                    rate: displayRate(oriented),
                  })}
                </Text>
              )}
              {!detail.hasEntries && detail.openedOn && (
                <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                  {t('accounts.openedOn', { day: formatDayMonth(detail.openedOn, language) })}
                </Text>
              )}
            </View>

            <View style={styles.actions}>
              <AccountAction
                icon="arrow-up-right"
                label={t('quickAdd.expense')}
                onPress={() => actions.quickAdd('expense')}
                testID="account-expense"
              />
              <AccountAction
                icon="arrow-down-left"
                label={t('quickAdd.income')}
                onPress={() => actions.quickAdd('income')}
                testID="account-income"
              />
              <AccountAction
                icon="arrow-left-right"
                label={t('quickAdd.transfer')}
                onPress={() => actions.quickAdd('transfer')}
                testID="account-transfer"
              />
              <AccountAction
                icon="ellipsis"
                label={t('accounts.more')}
                onPress={showMenu}
                testID="account-more"
              />
            </View>

            {month && detail.hasEntries && (
              <View style={styles.month}>
                <MonthTile
                  icon="arrow-down-left"
                  color={colors.income}
                  label={t('accounts.inMonth', { month: formatMonth(today, language) })}
                  value={month.in}
                />
                <MonthTile
                  icon="arrow-up-right"
                  color={colors.expense}
                  label={t('accounts.outMonth', { month: formatMonth(today, language) })}
                  value={negate(month.out)}
                />
              </View>
            )}
          </>
        )}

        {activity}
      </ScrollView>
    </>
  );
}

type MonthTileProps = {
  icon: IconName;
  color: string;
  label: string;
  value: Parameters<typeof AmountText>[0]['value'];
};

function MonthTile({ icon, color, label, value }: MonthTileProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface }]}>
      <View style={styles.tileHead}>
        <Icon name={icon} size={14} color={color} />
        <Text style={[typography.label, { color: colors.textSecondary }]}>{label}</Text>
      </View>
      <AmountText value={value} size="tile" sign="negativeOnly" />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl + 4,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: 96,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  balance: {
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  month: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  tile: {
    flex: 1,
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
});
