import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { InvestmentView } from '@/domain/ports';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  Button,
  DetailRow,
  ExchangeAmountField,
  FieldError,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  RatePill,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { type MoveMode, useMoveMoneyForm } from '../hooks/use-move-money-form';

/** Flow 5 F · Add money / Withdraw: a transfer (or exchange) with another account. */
export function MoveMoneySheet() {
  const services = useServices();
  const { id, mode } = useLocalSearchParams<{ id: string; mode: MoveMode }>();
  const view = useObservable(services.ledger.investment(id));
  return view ? (
    <MoveMoneyForm view={view} mode={mode === 'withdraw' ? 'withdraw' : 'add'} />
  ) : null;
}

function MoveMoneyForm({ view, mode }: { view: InvestmentView; mode: MoveMode }) {
  const { colors } = useTheme();
  const { t } = useT();
  const { account } = view;
  const form = useMoveMoneyForm(view, mode);
  const { from, to } = form;
  const other = form.other.other;
  const title = t(mode === 'add' ? 'invest.addMoney' : 'invest.withdraw');

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton label={t('edit.cancel')} onPress={() => router.back()} testID="move-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {title}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="move-sheet"
      >
        {other ? (
          <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
            <DetailRow
              icon="landmark"
              label={t(mode === 'add' ? 'quickAdd.from' : 'quickAdd.to')}
              value={
                other.currency === account.currency
                  ? other.name
                  : `${other.name} · ${other.currency}`
              }
              onPress={form.other.choose}
              testID="move-account"
            />
          </View>
        ) : (
          <FieldError text={t('invest.noOther')} />
        )}
        {form.exchange && from && to ? (
          <>
            <ExchangeAmountField
              caption={t('quickAdd.youSend')}
              value={form.amountText}
              onChangeText={form.setAmount}
              account={from}
              accountLabel={t('quickAdd.from')}
              onPressAccount={mode === 'add' ? form.other.choose : () => undefined}
              testID="move-send"
            />
            <RatePill
              rate={form.rate ?? '—'}
              tag={t('quickAdd.calculated')}
              reference={form.reference}
              testID="move-rate"
            />
            <ExchangeAmountField
              caption={t('quickAdd.youReceive')}
              value={form.receivedText}
              onChangeText={form.setReceived}
              estimate={form.estimate ? formatAmount(form.estimate, 'negativeOnly') : undefined}
              estimateHint={t('quickAdd.estimated')}
              account={to}
              accountLabel={t('quickAdd.to')}
              onPressAccount={mode === 'withdraw' ? form.other.choose : () => undefined}
              testID="move-receive"
            />
          </>
        ) : (
          from && (
            <FormField label={t('quickAdd.amount')} flex={0}>
              <AmountInput
                value={form.amountText}
                onChangeText={form.setAmount}
                currency={from.currency}
                accessibilityLabel={t('quickAdd.amount')}
                testID="move-amount"
              />
            </FormField>
          )
        )}
        {form.overdraw && (
          <Notice
            tone="warning"
            text={t('invest.overdraw', {
              amount: `${account.currency} ${formatAmount(view.value, 'negativeOnly')}`,
              name: account.name,
            })}
          />
        )}
        <Notice text={t('invest.moveCaption')} />
        <Button
          label={title}
          icon={mode === 'add' ? 'arrow-down-left' : 'arrow-up-right'}
          disabled={!form.canSave}
          onPress={() => void form.save()}
          testID="move-confirm"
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
});
