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

const FROM = new Set<Account['type']>(['cash', 'bank']);

/** Flow 5 G · Lend more: amount, from which account, date. */
export function LendMoreSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.asset(id));
  return view?.account.assetTerms?.lending ? <LendMoreForm view={view} /> : null;
}

function LendMoreForm({ view }: { view: AssetView }) {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const today = services.calendar.today();
  const { account, value } = view;
  const [amountText, setAmountText] = useState('');
  const [day, setDay] = useState<LocalDate>(today);
  const from = useOtherAccount(account, { sameCurrency: true, types: FROM });
  const amount = parseAmountInput(amountText, account.currency);
  const canSave = !!amount && amount.amountMinor > 0 && !!from.other;
  const after = money(value.amountMinor + (amount?.amountMinor ?? 0), account.currency);

  async function save() {
    if (!canSave || !amount) return;
    const saved = await services.lendMore({
      id: services.newId(),
      accountId: account.id,
      fromAccountId: from.other!.id,
      amount,
      occurredOn: day,
    });
    router.back();
    toast.show({
      message: t('lending.lentToast'),
      icon: 'check',
      action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(saved.id) },
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="lend-more-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('lending.lendMore')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="lend-more-sheet"
      >
        <FormField label={t('quickAdd.amount')} flex={0}>
          <AmountInput
            value={amountText}
            onChangeText={setAmountText}
            currency={account.currency}
            accessibilityLabel={t('quickAdd.amount')}
            testID="lend-more-amount"
          />
        </FormField>
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          {from.other ? (
            <DetailRow
              icon="landmark"
              label={t('quickAdd.from')}
              value={from.other.name}
              onPress={from.choose}
              testID="lend-more-from"
            />
          ) : (
            <FieldError text={t('assets.noInto', { currency: account.currency })} />
          )}
          <DetailRow icon="calendar-range" label={t('invest.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(day)}
              label={t('invest.date')}
              onChange={(picked) => {
                const chosen = dayOfDate(picked);
                setDay(chosen > today ? today : chosen);
              }}
              testID="lend-more-date"
            />
          </DetailRow>
        </View>
        {amount && amount.amountMinor > 0 && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="lend-more-preview"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('lending.owedPreview', {
                from: formatAmount(value, 'negativeOnly'),
                to: formatAmount(after, 'negativeOnly'),
              })}
            </Text>
          </View>
        )}
        <Notice text={t('lending.lendCaption')} />
        <Button
          label={
            amount && amount.amountMinor > 0
              ? t('lending.lendButton', {
                  amount: `${amount.currency} ${formatAmount(amount, 'negativeOnly')}`,
                })
              : t('lending.lendMore')
          }
          icon="arrow-up-right"
          disabled={!canSave}
          onPress={() => void save()}
          testID="lend-more-confirm"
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
