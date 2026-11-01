import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { type Money, subtract } from '@/domain/money';
import { amountInputText, formatAmount, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  Button,
  CategoryIcon,
  HeaderButton,
  KeyboardDoneBar,
  PickerField,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { CardPaymentChips } from '../components/card-payment-chips';
import { usePayDraft } from '../state/pay-store';

/**
 * Flow 3 B, sheet version (Pay BBVA Oro): To is locked to the card, From is the last used account,
 * the amount starts at what avoids interest (S7). Saved as a card payment (a transfer).
 */
export function PayCardSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = services.calendar.today();
  const card = useObservable(services.ledger.account(id));
  const status = useObservable(services.ledger.cardStatus(id, today));
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const lastUsed = useObservable(services.ledger.lastUsedAccountId());
  const draft = usePayDraft();
  const from = balances.find((b) => b.account.id === draft.accountId)?.account;

  // Opens prefilled: From = last used (not a card), amount = To pay (or the total if nothing is due).
  const ready = !!status && lastUsed !== undefined && balances.length > 0;
  useEffect(() => {
    if (!ready) return;
    const sources = balances.filter((b) => b.account.type !== 'credit_card');
    const source =
      sources.find((b) => b.account.id === lastUsed)?.account ?? sources[0]?.account ?? null;
    const amount = status.toPay.amountMinor > 0 ? status.toPay : status.owed;
    usePayDraft.setState({
      kind: 'transfer',
      accountId: source?.id ?? null,
      toAccountId: id,
      amountText: amount.amountMinor > 0 ? amountInputText(amount) : '',
      description: '',
    });
    // Only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, id]);

  if (!card || !status) return null;
  const amount = parseAmountInput(draft.amountText, card.account.currency);
  const name = card.account.name;
  const money = (value: Money) => `${value.currency} ${formatAmount(value, 'negativeOnly')}`;

  async function pay() {
    if (!amount || !draft.accountId) return;
    await services.recordTransfer({
      fromAccountId: draft.accountId,
      toAccountId: id,
      amount,
      description: draft.description.trim(),
      day: today,
    });
    router.back();
    const left = subtract(status!.toPay, amount);
    toast.show({
      message:
        status!.toPay.amountMinor > 0 && left.amountMinor <= 0
          ? t('cards.paidToast')
          : left.amountMinor > 0
            ? t('cards.paymentToast', { amount: money(left) })
            : t('cards.paymentAdded'),
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton label={t('edit.cancel')} onPress={() => router.back()} testID="pay-cancel" />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[typography.headline, styles.title, { color: colors.textPrimary }]}
        >
          {t('cards.payTitle', { name })}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <AmountInput
          value={draft.amountText}
          onChangeText={draft.setAmountText}
          currency={card.account.currency}
          accessibilityLabel={t('quickAdd.amount')}
          testID="pay-amount"
        />
        <CardPaymentChips
          cardId={id}
          cardName={name}
          amountText={draft.amountText}
          setAmountText={draft.setAmountText}
        />
        <PickerField
          label={t('cards.from')}
          value={from?.name}
          subtitle={
            from ? `${t(`pickers.accountType.${from.type}`)} · ${from.currency}` : undefined
          }
          placeholder={t('quickAdd.choose')}
          leading={from && <CategoryIcon icon={from.icon} color={from.color} size="tiny" />}
          onPress={() =>
            router.push({ pathname: '/pick-account', params: { side: 'from', draft: 'pay' } })
          }
          testID="pay-from"
        />
        <Button
          label={t('cards.payCard')}
          icon="arrow-left-right"
          disabled={!amount || amount.amountMinor <= 0 || !draft.accountId}
          onPress={() => void pay()}
          testID="pay-confirm"
        />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    flexShrink: 1,
  },
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
  },
});
