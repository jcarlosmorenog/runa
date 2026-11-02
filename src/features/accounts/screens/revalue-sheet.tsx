import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { parsePositiveDecimal, revaluationOf } from '@/domain/finance';
import { type Money, money } from '@/domain/money';
import type { InvestmentView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import {
  dateOfDay,
  dayOfDate,
  formatAmount,
  formatDayMonth,
  formatDecimal,
  formatQuantity,
  parseAmountInput,
} from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  DateTimeField,
  DetailRow,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

/** Flow 5 F · Revalue: a new price per holding (or one total), a date, a live preview. */
export function RevalueSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.investment(id));
  return view ? <RevalueForm view={view} /> : null;
}

function RevalueForm({ view }: { view: InvestmentView }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const today = services.calendar.today();
  const { account } = view;
  const holdingsMode = view.trackBy === 'holdings';
  const [day, setDay] = useState<LocalDate>(today);
  // Prefilled with the last prices (Flow 5 F).
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(
      view.holdings.map((h) => [h.symbol, formatDecimal(h.price).replace(/,/g, '')]),
    ),
  );
  const [totalText, setTotalText] = useState('');

  const updates = view.holdings
    .map((h) => ({ symbol: h.symbol, price: parsePositiveDecimal(prices[h.symbol] ?? '') }))
    .filter((u): u is { symbol: string; price: string } => !!u.price);
  const total = parseAmountInput(totalText, account.currency);
  const difference: Money = holdingsMode
    ? revaluationOf(view.holdings, updates, account.currency)
    : money(total ? total.amountMinor - view.value.amountMinor : 0, account.currency);
  const after = money(view.value.amountMinor + difference.amountMinor, account.currency);
  const changed = difference.amountMinor !== 0;

  async function save() {
    const revalued = await services.revalueInvestment({
      id: services.newId(),
      accountId: account.id,
      occurredOn: day,
      prices: holdingsMode ? updates : [],
      total: holdingsMode ? null : total,
    });
    router.back();
    toast.show(
      revalued
        ? {
            message: t('invest.revalued'),
            icon: 'check',
            action: {
              label: t('quickAdd.undo'),
              onPress: () => void services.deleteEntry(revalued.id),
            },
          }
        : { message: t('invest.noChange') },
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="revalue-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('invest.revalueTitle')}
        </Text>
        <HeaderButton
          label={t('invest.save')}
          bold
          disabled={!changed}
          onPress={() => void save()}
          testID="revalue-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="revalue-sheet"
      >
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <DetailRow icon="calendar-range" label={t('invest.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(day)}
              label={t('invest.date')}
              onChange={(value) => {
                const picked = dayOfDate(value);
                setDay(picked > today ? today : picked);
              }}
              testID="revalue-date"
            />
          </DetailRow>
        </View>
        {holdingsMode ? (
          view.holdings.map((h) => (
            <View key={h.symbol} style={styles.priceRow} testID={`revalue-row-${h.symbol}`}>
              <View style={styles.flex}>
                <Text style={[typography.body, { color: colors.textPrimary }]}>{h.symbol}</Text>
                <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                  {formatQuantity(h.quantity)} ·{' '}
                  {t('invest.was', { price: formatDecimal(h.price) })}
                </Text>
              </View>
              <View style={styles.price}>
                <TextField
                  value={prices[h.symbol] ?? ''}
                  onChangeText={(text) => setPrices((all) => ({ ...all, [h.symbol]: text }))}
                  placeholder={formatDecimal(h.price)}
                  keyboardType="decimal-pad"
                  maxLength={14}
                  testID={`revalue-price-${h.symbol}`}
                />
              </View>
            </View>
          ))
        ) : (
          <FormField label={t('invest.totalValue')} flex={0}>
            <AmountInput
              value={totalText}
              onChangeText={setTotalText}
              currency={account.currency}
              accessibilityLabel={t('invest.totalValue')}
              testID="revalue-total"
            />
          </FormField>
        )}
        {changed && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="revalue-preview"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('invest.revaluePreview', {
                from: formatAmount(view.value, 'negativeOnly'),
                to: formatAmount(after, 'negativeOnly'),
              })}
            </Text>
            <Text
              style={[
                typography.subhead,
                { color: difference.amountMinor > 0 ? colors.income : colors.expense },
              ]}
            >
              {t('invest.revalueChange', {
                amount: formatAmount(difference, 'exceptZero'),
                date: formatDayMonth(day, language),
              })}
            </Text>
          </View>
        )}
        <Notice text={t('invest.revalueCaption')} />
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
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  card: {
    borderRadius: radius.field,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  price: {
    width: 130,
  },
  preview: {
    gap: spacing.xs,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
});
