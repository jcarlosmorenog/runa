import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Money } from '@/domain/money';
import type { InvestmentView } from '@/domain/ports';
import { formatAmount, formatDecimal, formatQuantity } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  Button,
  DetailRow,
  FieldError,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  LinkButton,
  Notice,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useSellForm } from '../hooks/use-sell-form';

/** Flow 5 F · Sell: holding, quantity (Max), price, fee; received in this account's cash or another. */
export function SellSheet() {
  const services = useServices();
  const { id, symbol } = useLocalSearchParams<{ id: string; symbol?: string }>();
  const view = useObservable(services.ledger.investment(id));
  return view ? <SellForm view={view} symbol={symbol} /> : null;
}

function SellForm({ view, symbol }: { view: InvestmentView; symbol?: string }) {
  const { colors } = useTheme();
  const { t } = useT();
  const { account } = view;
  const form = useSellForm(view, symbol);
  const { fields, set, holding, proceeds, gain, to } = form;
  const money2 = (m: Money) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton label={t('edit.cancel')} onPress={() => router.back()} testID="sell-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('invest.sell')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="sell-sheet"
      >
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <DetailRow
            icon="chart-line"
            label={t('invest.holding')}
            value={
              holding
                ? t('invest.holdingShort', {
                    symbol: holding.symbol,
                    quantity: formatQuantity(holding.quantity),
                  })
                : '—'
            }
            onPress={view.holdings.length > 1 ? form.chooseHolding : undefined}
            testID="sell-holding"
          />
        </View>
        <View style={styles.pair}>
          <FormField label={t('invest.quantity')}>
            <TextField
              value={fields.quantityText}
              onChangeText={set.quantity}
              placeholder={form.maxLabel}
              keyboardType="decimal-pad"
              maxLength={14}
              testID="sell-quantity"
            />
            {form.errors.quantity && <FieldError text={t('invest.quantityRequired')} />}
          </FormField>
          <FormField label={t('invest.pricePerShare')}>
            <TextField
              value={fields.priceText}
              onChangeText={set.price}
              placeholder="198.00"
              keyboardType="decimal-pad"
              maxLength={14}
              testID="sell-price"
            />
            {form.errors.price && <FieldError text={t('invest.priceRequired')} />}
          </FormField>
        </View>
        <LinkButton
          icon="arrow-up-right"
          label={t('invest.max', { quantity: form.maxLabel })}
          onPress={form.useMax}
          testID="sell-max"
        />
        {form.tooMany && <FieldError text={t('invest.tooMany', { quantity: form.maxLabel })} />}
        <FormField label={t('invest.fee')} hint={t('invest.optional')} flex={0}>
          <AmountInput
            value={fields.feeText}
            onChangeText={set.fee}
            currency={account.currency}
            compact
            accessibilityLabel={t('invest.fee')}
            testID="sell-fee"
          />
        </FormField>
        <FormField label={t('invest.receiveIn')} flex={0}>
          <SegmentedControl
            options={[
              { value: 'cash', label: t('invest.cashIn', { name: account.name }) },
              { value: 'account', label: t('invest.anotherAccount') },
            ]}
            value={fields.target}
            onChange={form.setTarget}
            testID="sell-target"
          />
        </FormField>
        {fields.target === 'account' &&
          (to ? (
            <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
              <DetailRow
                icon="landmark"
                label={t('invest.account')}
                value={to.name}
                onPress={form.receiver.choose}
                testID="sell-to"
              />
            </View>
          ) : (
            <FieldError text={t('invest.noTarget', { currency: account.currency })} />
          ))}
        {holding && proceeds && !form.tooMany && (
          <View
            style={[styles.summary, { backgroundColor: colors.accentSoft }]}
            testID="sell-summary"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('invest.buySummary', {
                quantity: formatQuantity(form.quantity!),
                price: formatDecimal(form.price!),
                amount: money2(proceeds),
              })}
            </Text>
            <Text style={[typography.subhead, { color: colors.accent }]}>
              {fields.target === 'cash'
                ? t('invest.toCash', {
                    name: account.name,
                    before: formatAmount(view.cash, 'negativeOnly'),
                    after: formatAmount(form.cashAfter, 'negativeOnly'),
                  })
                : t('invest.toAccount', { name: to?.name ?? '' })}
            </Text>
            {gain && (
              <Text
                style={[
                  typography.subhead,
                  styles.bold,
                  { color: gain.amountMinor < 0 ? colors.expense : colors.income },
                ]}
                testID="sell-gain"
              >
                {t('invest.realizedGain', { amount: formatAmount(gain, 'exceptZero') })}
              </Text>
            )}
          </View>
        )}
        <Notice text={t('invest.sellCaption')} />
        <Button
          label={holding ? t('invest.sellButton', { symbol: holding.symbol }) : t('invest.sell')}
          icon="circle-dollar-sign"
          disabled={!form.canSell}
          onPress={() => void form.sell()}
          testID="sell-confirm"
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
  pair: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  card: {
    borderRadius: radius.field,
  },
  summary: {
    gap: spacing.xs,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
  bold: {
    fontWeight: '700',
  },
});
