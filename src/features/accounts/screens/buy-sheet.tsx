import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { parsePositiveDecimal, parseSymbol } from '@/domain/finance';
import { type Money, money, roundToMinor } from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import type { InvestmentView } from '@/domain/ports';
import { formatAmount, formatDecimal, formatQuantity, parseAmountInput } from '@/shared/format';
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
  Notice,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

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
  const toast = useToast();
  const services = useServices();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const { account } = view;
  const [symbolText, setSymbol] = useState('');
  const [quantityText, setQuantity] = useState('');
  const [priceText, setPrice] = useState('');
  const [feeText, setFee] = useState('');
  const [source, setSource] = useState<'cash' | 'account'>('cash');
  const [chosen, setChosen] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  // Another account in the same currency: cash, a bank or another investment.
  const others = balances
    .map((b) => b.account)
    .filter(
      (a) =>
        a.id !== account.id &&
        a.currency === account.currency &&
        (a.type === 'cash' || a.type === 'bank' || a.type === 'investment'),
    );
  const from = others.find((a) => a.id === chosen) ?? others[0] ?? null;

  const symbol = parseSymbol(symbolText);
  const quantity = parsePositiveDecimal(quantityText);
  const price = parsePositiveDecimal(priceText);
  const fee = parseAmountInput(feeText, account.currency);
  const cost: Money | null =
    quantity && price ? roundToMinor(new Dec(quantity).times(price), account.currency) : null;
  const out = cost ? cost.amountMinor + (fee?.amountMinor ?? 0) : 0;
  const cashAfter = money(view.cash.amountMinor - out, account.currency);
  const canBuy = !!symbol && !!cost && (source === 'cash' || !!from);
  const money2 = (m: Money) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;

  function chooseAccount() {
    const options = [...others.map((a) => a.name), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('invest.account'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = others[index];
        if (picked) setChosen(picked.id);
      },
    );
  }

  async function buy() {
    setTried(true);
    if (!canBuy || !symbol || !quantity || !price) return;
    const bought = await services.buyHolding({
      id: services.newId(),
      accountId: account.id,
      symbol,
      quantity,
      price,
      fee: fee && fee.amountMinor > 0 ? fee : null,
      fromAccountId: source === 'cash' ? null : from!.id,
      occurredOn: services.calendar.today(),
    });
    router.back();
    toast.show({
      message: t('invest.bought', { symbol }),
      icon: 'check',
      action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(bought.id) },
    });
  }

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
            value={symbolText}
            onChangeText={setSymbol}
            autoCapitalize="characters"
            placeholder="NVDA"
            maxLength={12}
            testID="buy-symbol"
          />
          {tried && !symbol && <FieldError text={t('invest.symbolRequired')} />}
        </FormField>
        <View style={styles.pair}>
          <FormField label={t('invest.quantity')}>
            <TextField
              value={quantityText}
              onChangeText={setQuantity}
              placeholder="10"
              keyboardType="decimal-pad"
              maxLength={14}
              testID="buy-quantity"
            />
          </FormField>
          <FormField label={t('invest.pricePerShare')}>
            <TextField
              value={priceText}
              onChangeText={setPrice}
              placeholder="180.00"
              keyboardType="decimal-pad"
              maxLength={14}
              testID="buy-price"
            />
          </FormField>
        </View>
        {tried && (!quantity || !price) && <FieldError text={t('invest.quantityRequired')} />}
        <FormField label={t('invest.fee')} hint={t('invest.optional')} flex={0}>
          <AmountInput
            value={feeText}
            onChangeText={setFee}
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
            value={source}
            onChange={setSource}
            testID="buy-source"
          />
        </FormField>
        {source === 'account' &&
          (from ? (
            <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
              <DetailRow
                icon="landmark"
                label={t('invest.account')}
                value={from.name}
                onPress={chooseAccount}
                testID="buy-from"
              />
            </View>
          ) : (
            <FieldError text={t('invest.noSource', { currency: account.currency })} />
          ))}
        {cost && symbol && (
          <View
            style={[styles.summary, { backgroundColor: colors.accentSoft }]}
            testID="buy-summary"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('invest.buySummary', {
                quantity: formatQuantity(quantity!),
                price: formatDecimal(price!),
                amount: money2(cost),
              })}
            </Text>
            <Text style={[typography.subhead, { color: colors.accent }]}>
              {source === 'cash'
                ? t('invest.fromCash', {
                    name: account.name,
                    before: formatAmount(view.cash, 'negativeOnly'),
                    after: formatAmount(cashAfter, 'negativeOnly'),
                  })
                : t('invest.fromAccount', { name: from?.name ?? '' })}
            </Text>
          </View>
        )}
        {source === 'cash' && cost && cashAfter.amountMinor < 0 && (
          <Notice
            tone="warning"
            text={t('invest.lowCash', { amount: money2(view.cash), name: account.name })}
          />
        )}
        <Notice text={t('invest.buyCaption')} />
        <Button
          label={symbol ? t('invest.buyButton', { symbol }) : t('invest.buy')}
          icon="shopping-cart"
          disabled={!canBuy}
          onPress={() => void buy()}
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
