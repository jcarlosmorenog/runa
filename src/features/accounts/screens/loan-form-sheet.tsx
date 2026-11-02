import { ActionSheetIOS, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { type LocalDate, dateParts, localDate } from '@/domain/time';
import { ACCOUNT_FORM_CURRENCIES } from '@/shared/account-form';
import { formatAmount, formatDay, formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  AmountInput,
  Button,
  CategoryIcon,
  ColorSwatches,
  DateTimeField,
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
} from '@/ui';

import { useLoanForm } from '../hooks/use-loan-form';

type LoanFormSheetProps = {
  nameError: string | null;
  onCancel: () => void;
  onSubmit: (draft: NonNullable<ReturnType<ReturnType<typeof useLoanForm>['draft']>>) => void;
};

/**
 * Flow 5 B · Loan: an existing loan as on the bank statement (a new one bought with an asset is
 * Flow 6). The preview shows the monthly payment and first rows as you type.
 */
export function LoanFormSheet({ nameError, onCancel, onSubmit }: LoanFormSheetProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const form = useLoanForm();
  const { values: v, set, errors, preview } = form;
  const money = (m: { currency: string } & Parameters<typeof formatAmount>[0]) =>
    `${m.currency} ${formatAmount(m, 'negativeOnly')}`;

  function save() {
    const draft = form.draft();
    if (draft) onSubmit(draft);
  }

  function choosePayFrom() {
    const options = [...form.sources.map((a) => a.name), t('loans.noPayFrom'), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('loans.payFrom'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index < form.sources.length) set.payFrom(form.sources[index]!.id);
        else if (index === form.sources.length) set.payFrom(null);
      },
    );
  }

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={onCancel} testID="loan-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('loans.title')}
        </Text>
        <HeaderButton
          label={t('accountForm.add')}
          bold
          disabled={!form.canAdd}
          onPress={save}
          testID="loan-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={styles.content}
        testID="loan-form"
      >
        <FormField label={t('accountForm.name')}>
          <TextField
            value={v.name}
            onChangeText={set.name}
            placeholder="Crédito Auto"
            maxLength={40}
            testID="loan-name"
          />
        </FormField>
        {nameError && <FieldError text={nameError} testID="loan-name-error" />}
        <View style={styles.pair}>
          <FormField label={t('loans.lender')} hint={t('accountForm.optional')} flex={2}>
            <TextField
              value={v.institution}
              onChangeText={set.institution}
              placeholder="BBVA"
              maxLength={40}
              testID="loan-lender"
            />
          </FormField>
          <FormField label={t('accountForm.currency')}>
            <SegmentedControl
              options={ACCOUNT_FORM_CURRENCIES.map((code) => ({ value: code, label: code }))}
              value={v.currency}
              onChange={set.currency}
              testID="loan-currency"
            />
          </FormField>
        </View>

        <FormField label={t('loans.owed')} hint={t('loans.owedHint')}>
          <AmountInput
            value={v.owedText}
            onChangeText={set.owedText}
            currency={v.currency}
            accessibilityLabel={t('loans.owed')}
            testID="loan-owed"
          />
          {errors.owed && <FieldError text={t('loans.owedRequired')} />}
          <Notice text={t('accountForm.notIncome')} />
        </FormField>

        <View style={styles.pair}>
          <FormField label={t('loans.rate')}>
            <View style={styles.suffixed}>
              <View style={styles.flex}>
                <TextField
                  value={v.rateText}
                  onChangeText={set.rateText}
                  placeholder="12.5"
                  keyboardType="decimal-pad"
                  maxLength={6}
                  testID="loan-rate"
                />
              </View>
              <Text style={[typography.field, { color: colors.textSecondary }]}>%</Text>
            </View>
          </FormField>
          <FormField label={t('loans.paymentsLeft')}>
            <TextField
              value={v.leftText}
              onChangeText={set.leftText}
              placeholder="36"
              keyboardType="number-pad"
              maxLength={3}
              testID="loan-left"
            />
          </FormField>
        </View>
        {errors.rate && <FieldError text={t('loans.rateRequired')} />}
        {errors.payments && <FieldError text={t('loans.paymentsRequired')} />}

        <View style={styles.pair}>
          <FormField label={t('loans.totalPayments')} hint={t('accountForm.optional')}>
            <TextField
              value={v.totalText}
              onChangeText={set.totalText}
              placeholder="60"
              keyboardType="number-pad"
              maxLength={3}
              testID="loan-total"
            />
          </FormField>
          <View style={styles.flex} />
        </View>
        {errors.total && <FieldError text={t('loans.totalTooSmall')} />}

        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <View style={styles.toggle}>
            <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
              {t('loans.vat')}
            </Text>
            <Switch
              value={v.vat}
              onValueChange={set.vat}
              trackColor={{ true: colors.accent }}
              accessibilityLabel={t('loans.vat')}
              testID="loan-vat"
            />
          </View>
          <DetailRow icon="calendar-range" label={t('loans.nextPayment')}>
            <DateTimeField
              mode="date"
              value={toDate(form.nextPaymentOn)}
              label={t('loans.nextPayment')}
              onChange={(value) => set.nextPaymentOn(localDateOf(value))}
              testID="loan-next"
            />
          </DetailRow>
          <DetailRow
            icon="landmark"
            label={t('loans.payFrom')}
            value={form.payFromAccount?.name ?? t('loans.noPayFrom')}
            onPress={choosePayFrom}
            testID="loan-pay-from"
          />
        </View>

        {preview && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="loan-preview"
          >
            <Text style={[typography.body, { color: colors.textPrimary }]}>
              {t('loans.preview', {
                amount: money(preview.payment),
                date: formatDay(preview.last, language),
              })}
            </Text>
            {preview.rows.map((row) => (
              <Text key={row.number} style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('loans.previewRow', {
                  date: formatDayMonth(row.dueOn, language),
                  principal: formatAmount(row.principal, 'negativeOnly'),
                  interest: formatAmount(row.interest, 'negativeOnly'),
                  vat: formatAmount(row.vat, 'negativeOnly'),
                })}
              </Text>
            ))}
            <Text style={[typography.subhead, { color: colors.textTertiary }]}>
              {t('loans.previewHint')}
            </Text>
          </View>
        )}

        <FormField label={t('accountForm.iconColor')}>
          <View style={styles.look}>
            <CategoryIcon icon="hand-coins" color={v.color} />
            <View style={styles.flex}>
              <ColorSwatches value={v.color} onChange={set.color} />
            </View>
          </View>
        </FormField>

        <Button label={t('loans.add')} icon="plus" onPress={save} testID="loan-add" />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} />
    </>
  );
}

function toDate(day: LocalDate): Date {
  const { year, month, day: date } = dateParts(day);
  return new Date(year, month - 1, date, 12);
}

/** A native picker's Date (phone time zone) as the day it shows. */
function localDateOf(value: Date): LocalDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return localDate(`${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`);
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  content: {
    gap: spacing.xl + 4,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  flex: {
    flex: 1,
  },
  suffixed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  card: {
    borderRadius: radius.field,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
  },
  preview: {
    gap: spacing.sm,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
  look: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
});
