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
  ExchangeAmountField,
  FieldError,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  RatePill,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useBuyForm } from '../hooks/use-buy-form';

/** Flow 5 F · Buy (S5): symbol, quantity, price, fee; paid from this account's cash or another. */
export function BuySheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.investment(id));
  return view ? <BuyForm view={view} /> : null;
}

function BuyForm({ view }: { view: InvestmentView }) {
  const { colors } = useTheme();
  const { t } = useT();
  const { account } = view;
  const form = useBuyForm(view);
  const { fields, set, from, cost, symbol } = form;
  const money2 = (m: Money) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton label={t('edit.cancel')} onPress={() => router.back()} testID="buy-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('invest.buy')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="buy-sheet"
      >
        <FormField label={t('invest.symbol')} flex={0}>
          <TextField
            value={fields.symbolText}
            onChangeText={set.symbol}
            autoCapitalize="characters"
            placeholder="NVDA"
            maxLength={12}
            testID="buy-symbol"
          />
          {form.errors.symbol && <FieldError text={t('invest.symbolRequired')} />}
        </FormField>
        <View style={styles.pair}>
          <FormField label={t('invest.quantity')}>
            <TextField
              value={fields.quantityText}
              onChangeText={set.quantity}
              placeholder="10"
              keyboardType="decimal-pad"
              maxLength={14}
              testID="buy-quantity"
            />
            {form.errors.quantity && <FieldError text={t('invest.quantityRequired')} />}
          </FormField>
          <FormField label={t('invest.pricePerShare')}>
            <TextField
              value={fields.priceText}
              onChangeText={set.price}
              placeholder="180.00"
              keyboardType="decimal-pad"
              maxLength={14}
              testID="buy-price"
            />
            {form.errors.price && <FieldError text={t('invest.priceRequired')} />}
          </FormField>
        </View>
        <FormField label={t('invest.fee')} hint={t('invest.optional')} flex={0}>
          <AmountInput
            value={fields.feeText}
            onChangeText={set.fee}
            currency={account.currency}
            compact
            accessibilityLabel={t('invest.fee')}
            testID="buy-fee"
          />
        </FormField>
        <FormField label={t('invest.payFrom')} flex={0}>
          <SegmentedControl
            options={[
              { value: 'cash', label: t('invest.cashIn', { name: account.name }) },
              { value: 'account', label: t('invest.anotherAccount') },
            ]}
            value={fields.source}
            onChange={form.setSource}
            testID="buy-source"
          />
        </FormField>
        {fields.source === 'account' &&
          (from ? (
            <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
              <DetailRow
                icon="landmark"
                label={t('invest.account')}
                value={
                  from.currency === account.currency ? from.name : `${from.name} · ${from.currency}`
                }
                onPress={form.payer.choose}
                testID="buy-from"
              />
            </View>
          ) : (
            <FieldError text={t('invest.noSource')} />
          ))}
        {form.foreign && from && (
          <>
            <ExchangeAmountField
              caption={t('quickAdd.youSend')}
              value={fields.sentText}
              onChangeText={set.sent}
              estimate={form.estimate ? formatAmount(form.estimate, 'negativeOnly') : undefined}
              estimateHint={t('quickAdd.estimated')}
              account={from}
              accountLabel={t('quickAdd.from')}
              onPressAccount={form.payer.choose}
              testID="buy-send"
            />
            <RatePill
              rate={form.rate ?? '—'}
              tag={t('quickAdd.calculated')}
              reference={form.reference}
              testID="buy-rate"
            />
          </>
        )}
        {cost && symbol && (
          <View
            style={[styles.summary, { backgroundColor: colors.accentSoft }]}
            testID="buy-summary"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('invest.buySummary', {
                quantity: formatQuantity(form.quantity!),
                price: formatDecimal(form.price!),
                amount: money2(cost),
              })}
            </Text>
            <Text style={[typography.subhead, { color: colors.accent }]}>
              {fields.source === 'cash'
                ? t('invest.fromCash', {
                    name: account.name,
                    before: formatAmount(view.cash, 'negativeOnly'),
                    after: formatAmount(form.cashAfter, 'negativeOnly'),
                  })
                : form.foreign && form.sent
                  ? t('invest.fromAccountSent', {
                      name: from?.name ?? '',
                      amount: money2(form.sent),
                    })
                  : t('invest.fromAccount', { name: from?.name ?? '' })}
            </Text>
          </View>
        )}
        {fields.source === 'cash' && cost && form.cashAfter.amountMinor < 0 && (
          <Notice
            tone="warning"
            text={t('invest.lowCash', { amount: money2(view.cash), name: account.name })}
          />
        )}
        <Notice text={t('invest.buyCaption')} />
        <Button
          label={symbol ? t('invest.buyButton', { symbol }) : t('invest.buy')}
          icon="shopping-cart"
          disabled={!form.canBuy}
          onPress={() => void form.buy()}
          testID="buy-confirm"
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
});
