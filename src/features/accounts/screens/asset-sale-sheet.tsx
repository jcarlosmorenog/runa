import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Account } from '@/domain/accounts';
import { money } from '@/domain/money';
import type { AssetView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { dateOfDay, dayOfDate, formatAmount, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  Button,
  DateTimeField,
  DetailRow,
  FieldError,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useOtherAccount } from '../hooks/use-other-account';

const INTO = new Set<Account['type']>(['cash', 'bank']);

/** Flow 5 G · Sell / close: what came in, into which account, the date; the asset is archived. */
export function AssetSaleSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.asset(id));
  return view && !view.sale ? <AssetSaleForm view={view} /> : null;
}

function AssetSaleForm({ view }: { view: AssetView }) {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const today = services.calendar.today();
  const { account, value } = view;
  const [receivedText, setReceivedText] = useState('');
  const [day, setDay] = useState<LocalDate>(today);
  const into = useOtherAccount(account, { sameCurrency: true, types: INTO });
  const loan = useObservable(services.ledger.loan(account.assetTerms?.linkedLoanId ?? ''));

  // Empty = closed with nothing back (written off, given away).
  const received = parseAmountInput(receivedText, account.currency) ?? money(0, account.currency);
  const difference = money(received.amountMinor - value.amountMinor, account.currency);
  const needsAccount = received.amountMinor > 0;
  const canSell = !needsAccount || !!into.other;
  const amount = (m: typeof value) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;

  async function sell() {
    if (!canSell) return;
    const sale = await services.sellAsset({
      id: services.newId(),
      accountId: account.id,
      received,
      intoAccountId: needsAccount ? into.other!.id : null,
      occurredOn: day,
    });
    router.back();
    toast.show({
      message: t('assets.soldToast', { name: account.name }),
      icon: 'check',
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.undoAssetSale({ id: sale.id, accountId: account.id }),
      },
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="asset-sale-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('assets.sellTitle')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="asset-sale-sheet"
      >
        <FormField label={t('assets.received')} hint={t('assets.receivedHint')} flex={0}>
          <AmountInput
            value={receivedText}
            onChangeText={setReceivedText}
            currency={account.currency}
            accessibilityLabel={t('assets.received')}
            testID="asset-sale-received"
          />
        </FormField>
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          {needsAccount &&
            (into.other ? (
              <DetailRow
                icon="landmark"
                label={t('assets.intoAccount')}
                value={into.other.name}
                onPress={into.choose}
                testID="asset-sale-into"
              />
            ) : (
              <FieldError text={t('assets.noInto', { currency: account.currency })} />
            ))}
          <DetailRow icon="calendar-range" label={t('invest.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(day)}
              label={t('invest.date')}
              onChange={(picked) => {
                const chosen = dayOfDate(picked);
                setDay(chosen > today ? today : chosen);
              }}
              testID="asset-sale-date"
            />
          </DetailRow>
        </View>
        <View
          style={[styles.preview, { backgroundColor: colors.accentSoft }]}
          testID="asset-sale-preview"
        >
          <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
            {needsAccount
              ? t('assets.salePreview', {
                  from: formatAmount(value, 'negativeOnly'),
                  to: formatAmount(received, 'negativeOnly'),
                })
              : t('assets.closePreview', { from: formatAmount(value, 'negativeOnly') })}
          </Text>
          {difference.amountMinor !== 0 && (
            <Text
              style={[
                typography.subhead,
                { color: difference.amountMinor > 0 ? colors.income : colors.expense },
              ]}
            >
              {t('assets.differenceLine', { amount: formatAmount(difference, 'exceptZero') })}
            </Text>
          )}
        </View>
        {loan && loan.owed.amountMinor > 0 && (
          <Notice
            tone="warning"
            text={t('assets.loanStays', { name: loan.account.name, amount: amount(loan.owed) })}
          />
        )}
        <Notice text={t('assets.saleCaption')} />
        <Button
          label={t(needsAccount ? 'assets.sellButton' : 'assets.closeButton')}
          icon="circle-dollar-sign"
          disabled={!canSell}
          onPress={() => void sell()}
          testID="asset-sale-confirm"
        />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  card: {
    borderRadius: radius.field,
  },
  preview: {
    gap: spacing.xs,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
});
