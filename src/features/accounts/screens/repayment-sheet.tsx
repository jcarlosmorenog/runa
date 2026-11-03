import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Account } from '@/domain/accounts';
import { interestEarnedOf } from '@/domain/categories';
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

/** Flow 5 G · Record repayment: amount, into account, of which interest (income), date. */
export function RepaymentSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.asset(id));
  return view?.account.assetTerms?.lending ? <RepaymentForm view={view} /> : null;
}

function RepaymentForm({ view }: { view: AssetView }) {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const today = services.calendar.today();
  const { account, value } = view;
  const borrower = account.assetTerms!.lending!.borrower;
  const [amountText, setAmountText] = useState('');
  const [interestText, setInterestText] = useState('');
  const [day, setDay] = useState<LocalDate>(today);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const into = useOtherAccount(account, { sameCurrency: true, types: INTO });
  const income = useObservable(services.ledger.categories('income')) ?? [];
  const category = income.find((c) => c.id === categoryId) ?? interestEarnedOf(income);

  const code = account.currency;
  const amount = parseAmountInput(amountText, code);
  const interest = parseAmountInput(interestText, code) ?? money(0, code);
  const principal = money((amount?.amountMinor ?? 0) - interest.amountMinor, code);
  const after = money(value.amountMinor - principal.amountMinor, code);
  const errors = {
    interest: !!amount && principal.amountMinor < 0,
    tooMuch: principal.amountMinor > value.amountMinor,
  };
  const canSave =
    !!amount && amount.amountMinor > 0 && !errors.interest && !errors.tooMuch && !!into.other;

  function chooseCategory() {
    const options = [...income.map((c) => c.name), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('lending.interestCategory'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = income[index];
        if (picked) setCategoryId(picked.id);
      },
    );
  }

  async function save() {
    if (!canSave || !amount) return;
    const saved = await services.recordRepayment({
      id: services.newId(),
      accountId: account.id,
      intoAccountId: into.other!.id,
      amount,
      interest,
      interestCategoryId: category?.id ?? null,
      occurredOn: day,
    });
    router.back();
    toast.show({
      message:
        after.amountMinor === 0
          ? t('lending.repaidToast', { borrower })
          : t('lending.repaymentToast'),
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
          testID="repayment-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('lending.repaymentTitle')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="repayment-sheet"
      >
        <FormField label={t('lending.amountBack')} flex={0}>
          <AmountInput
            value={amountText}
            onChangeText={setAmountText}
            currency={code}
            accessibilityLabel={t('lending.amountBack')}
            testID="repayment-amount"
          />
        </FormField>
        <FormField label={t('lending.ofWhichInterest')} hint={t('accountForm.optional')} flex={0}>
          <AmountInput
            value={interestText}
            onChangeText={setInterestText}
            currency={code}
            compact
            accessibilityLabel={t('lending.ofWhichInterest')}
            testID="repayment-interest"
          />
        </FormField>
        {errors.interest && <FieldError text={t('lending.interestTooBig')} />}
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          {into.other ? (
            <DetailRow
              icon="landmark"
              label={t('assets.intoAccount')}
              value={into.other.name}
              onPress={into.choose}
              testID="repayment-into"
            />
          ) : (
            <FieldError text={t('assets.noInto', { currency: code })} />
          )}
          {interest.amountMinor > 0 && (
            <DetailRow
              icon="tag"
              label={t('lending.interestCategory')}
              value={category?.name ?? '—'}
              onPress={chooseCategory}
              testID="repayment-category"
            />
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
              testID="repayment-date"
            />
          </DetailRow>
        </View>
        {amount && amount.amountMinor > 0 && !errors.interest && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="repayment-preview"
          >
            {errors.tooMuch ? (
              <Text style={[typography.subhead, { color: colors.expense }]}>
                {t('lending.tooMuch', { amount: formatAmount(value, 'negativeOnly') })}
              </Text>
            ) : principal.amountMinor === 0 ? (
              <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
                {t('lending.onlyInterest')}
              </Text>
            ) : (
              <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
                {t('lending.owedPreview', {
                  from: formatAmount(value, 'negativeOnly'),
                  to: formatAmount(after, 'negativeOnly'),
                })}
              </Text>
            )}
            {interest.amountMinor > 0 && (
              <Text style={[typography.subhead, { color: colors.income }]}>
                {t('lending.interestIsIncome', {
                  amount: formatAmount(interest, 'negativeOnly'),
                  category: category?.name ?? '',
                })}
              </Text>
            )}
          </View>
        )}
        <Notice text={t('lending.repaymentCaption')} />
        <Button
          label={t('lending.recordButton')}
          icon="check"
          disabled={!canSave}
          onPress={() => void save()}
          testID="repayment-confirm"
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
