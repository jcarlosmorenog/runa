import { router } from 'expo-router';
import { ActionSheetIOS, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { spokenAmount } from '@/shared/format';
import { useAmountsMasked } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  AppHeader,
  HiddenAmountsBanner,
  ListDivider,
  ReorderableList,
  RoundIconButton,
  SummaryCard,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { AccountRow } from '../components/account-row';
import { ArchivedAccounts } from '../components/archived-accounts';

/** Flow 5 A: net worth, then the groups in their fixed order with MXN subtotals. */
export function AccountsScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const hidden = useAmountsMasked();
  const worth = useObservable(services.ledger.netWorth(services.calendar.today()));

  // Flow 5 B: + → New account · Asset purchase (Flow 6).
  function add() {
    const options = [t('purchase.newAccount'), t('purchase.title'), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { options, cancelButtonIndex: 2, message: t('purchase.entry') },
      (index) => {
        if (index === 0) router.push('/account/new');
        if (index === 1) router.push('/asset-purchase');
      },
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content} testID="accounts">
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, { color: colors.textPrimary }]}
          >
            {t('accounts.title')}
          </Text>
          <RoundIconButton
            icon="plus"
            label={t('accounts.add')}
            accent
            onPress={add}
            testID="account-new"
          />
        </View>
        <HiddenAmountsBanner />
        {worth && (
          <>
            <SummaryCard
              label={t('accounts.netWorth')}
              linkLabel={t('accounts.insights')}
              value={worth.total}
              approximate={worth.approximate}
              sign="negativeOnly"
              tiles={[
                { label: t('accounts.assets'), value: worth.assets },
                { label: t('accounts.debt'), value: worth.debt },
              ]}
              onPress={() => router.navigate('/insights')}
              accessibilityLabel={t('accounts.netWorthA11y', {
                amount: hidden ? t('amount.hidden') : spokenAmount(worth.total, language),
              })}
              accessibilityHint={worth.approximate ? t('accounts.approximate') : undefined}
              testID="net-worth"
            />
            {worth.groups.map((group) => (
              <View key={group.key} style={styles.group} testID={`group-${group.key}`}>
                <View style={styles.groupHeader}>
                  <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
                    {t(`accounts.groups.${group.key}`)}
                  </Text>
                  {group.approximate && (
                    <Text style={[typography.amountRow, { color: colors.textSecondary }]}>≈ </Text>
                  )}
                  <AmountText
                    value={group.subtotal}
                    sign="negativeOnly"
                    colored={group.subtotal.amountMinor < 0}
                  />
                </View>
                <Surface padded={false}>
                  {/* Hold and drag to reorder within the group (as Categories, Flow 7). */}
                  <ReorderableList
                    items={group.rows.map((row) => ({ key: row.account.id, row }))}
                    onReorder={(id, to) => void services.moveAccount(id, to)}
                    renderItem={({ row }, handle, index) => (
                      <View>
                        {index > 0 && <ListDivider />}
                        {handle(
                          <AccountRow
                            row={row}
                            onPress={() =>
                              router.push({
                                pathname: '/accounts/[id]',
                                params: { id: row.account.id },
                              })
                            }
                            onMove={(step) =>
                              void services.moveAccount(row.account.id, index + step)
                            }
                          />,
                        )}
                      </View>
                    )}
                  />
                </Surface>
              </View>
            ))}
          </>
        )}
        <ArchivedAccounts />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.xl + 4,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingBottom: 96,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flex: {
    flex: 1,
  },
  group: {
    gap: spacing.md,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
});
