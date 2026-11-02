import { router, useLocalSearchParams } from 'expo-router';
import { ActionSheetIOS, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ExtraPaymentApply } from '@/application/loans';
import { useServices } from '@/di';
import type { LoanOutlook } from '@/domain/finance';
import { type Money, subtract } from '@/domain/money';
import type { LoanView } from '@/domain/ports';
import { dateOfDay, dayOfDate, formatAmount, formatMonthYear } from '@/shared/format';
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
  Icon,
  KeyboardDoneBar,
  Notice,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useExtraPaymentForm } from '../hooks/use-extra-payment-form';

/** Flow 5 E · Extra payment (S11): all of it to principal; reduce term or reduce payment. */
export function ExtraPaymentSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.loan(id));
  return view ? <ExtraPaymentForm view={view} /> : null;
}

function ExtraPaymentForm({ view }: { view: LoanView }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const form = useExtraPaymentForm(view);
  const money = (m: Money) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;
  const month = (o: LoanOutlook) => (o.lastDueOn ? formatMonthYear(o.lastDueOn, language) : '—');

  function chooseFrom() {
    const options = [...form.sources.map((a) => a.name), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('loans.from'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const chosen = form.sources[index];
        if (chosen) form.setFrom(chosen.id);
      },
    );
  }

  async function pay() {
    const receipt = await form.pay();
    if (!receipt) return;
    router.back();
    toast.show({
      message: t('loans.extraAdded'),
      icon: 'check',
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.undoExtraPayment(receipt),
      },
    });
  }

  const before = form.before;
  const options = form.options;
  const card = (apply: ExtraPaymentApply) => {
    const selected = form.apply === apply;
    const after = options ? (apply === 'term' ? options.reduceTerm : options.reducePayment) : null;
    const title = t(apply === 'term' ? 'loans.reduceTerm' : 'loans.reducePayment');
    const was = before
      ? apply === 'term'
        ? month(before)
        : t('loans.perMonth', { amount: formatAmount(before.payment, 'negativeOnly') })
      : '—';
    const value = after
      ? t('loans.change', {
          from: apply === 'term' ? month(before!) : formatAmount(before!.payment, 'negativeOnly'),
          to:
            apply === 'term'
              ? month(after)
              : t('loans.perMonth', { amount: formatAmount(after.payment, 'negativeOnly') }),
        })
      : was;
    const saved = after && before ? subtract(before.interest, after.interest) : null;
    return (
      <Pressable
        key={apply}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={[title, value, saved ? t('loans.saves', { amount: money(saved) }) : '']
          .filter(Boolean)
          .join(', ')}
        onPress={() => form.setApply(apply)}
        style={[
          styles.option,
          {
            borderColor: selected ? colors.accent : colors.border,
            backgroundColor: selected ? colors.accentSoft : colors.surface,
          },
        ]}
        testID={`extra-${apply}`}
      >
        <View style={styles.optionHead}>
          <Text
            style={[
              typography.callout,
              styles.flex,
              { color: selected ? colors.accent : colors.textPrimary },
            ]}
          >
            {title}
          </Text>
          <Icon
            name={selected ? 'circle-check' : 'circle'}
            size={18}
            color={selected ? colors.accent : colors.textTertiary}
          />
        </View>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t(apply === 'term' ? 'loans.ends' : 'loans.paymentLabel')}
        </Text>
        <Text style={[typography.amountRow, { color: colors.textPrimary }]}>{value}</Text>
        {saved && saved.amountMinor > 0 && (
          <Text style={[typography.subhead, { color: colors.income }]}>
            {t('loans.saves', { amount: money(saved) })}
          </Text>
        )}
      </Pressable>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="extra-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('loans.extraPayment')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        testID="extra-sheet"
      >
        <FormField label={t('loans.amount')}>
          <AmountInput
            value={form.text}
            onChangeText={form.setText}
            currency={view.account.currency}
            accessibilityLabel={t('loans.amount')}
            autoFocus
            testID="extra-amount"
          />
          {form.tooMuch && (
            <FieldError text={t('loans.extraTooMuch', { amount: money(view.owed) })} />
          )}
        </FormField>

        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <DetailRow
            icon="landmark"
            label={t('loans.from')}
            value={form.from?.name ?? '—'}
            onPress={chooseFrom}
            testID="extra-from"
          />
          <DetailRow icon="calendar-range" label={t('loans.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(form.occurredOn)}
              label={t('loans.date')}
              onChange={(value) => form.setOccurredOn(dayOfDate(value))}
              testID="extra-date"
            />
          </DetailRow>
        </View>
        {!form.from && (
          <FieldError text={t('loans.extraNoSource', { currency: view.account.currency })} />
        )}

        {form.paysOff ? (
          <Notice text={t('loans.paysOff')} testID="extra-pays-off" />
        ) : (
          <View style={styles.apply}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('loans.applyTo')}
            </Text>
            <View accessibilityRole="radiogroup" style={styles.options}>
              {card('term')}
              {card('payment')}
            </View>
          </View>
        )}
        <Notice text={t('loans.extraCaption')} />
        <Button
          label={
            form.amount && form.amount.amountMinor > 0
              ? t('loans.payAmount', { amount: money(form.amount) })
              : t('loans.pay')
          }
          icon="check"
          disabled={!form.canPay}
          onPress={() => void pay()}
          testID="extra-pay"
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
  apply: {
    gap: spacing.sm,
  },
  options: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  option: {
    flex: 1,
    gap: 4,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderRadius: radius.field,
  },
  optionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
