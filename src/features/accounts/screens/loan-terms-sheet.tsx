import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { LoanView } from '@/domain/ports';
import { formatAmount, formatDayMonth, formatMonthYear } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  FieldError,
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

import { useLoanTermsForm } from '../hooks/use-loan-terms-form';

/** Flow 5 E · Edit terms: future payments recalculate; paid rows keep their real amounts. */
export function LoanTermsSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.loan(id));
  return view ? <LoanTermsForm view={view} /> : null;
}

function LoanTermsForm({ view }: { view: LoanView }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const form = useLoanTermsForm(view);
  const { preview } = form;

  async function save() {
    if (!(await form.save())) return;
    router.back();
    toast.show({ message: t('loans.termsSaved'), icon: 'check' });
  }

  const amount = (value: Parameters<typeof formatAmount>[0]) => formatAmount(value, 'negativeOnly');
  const ends = (day: Parameters<typeof formatMonthYear>[0] | null) =>
    day ? formatMonthYear(day, language) : '—';
  const change = (from: string, to: string) =>
    from === to ? t('loans.noChange', { value: to }) : t('loans.change', { from, to });

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="terms-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('loans.termsTitle')}
        </Text>
        <HeaderButton
          label={t('edit.save')}
          bold
          disabled={!form.canSave}
          onPress={() => void save()}
          testID="terms-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        testID="loan-terms"
      >
        <View style={styles.pair}>
          <FormField label={t('loans.rate')} flex={2}>
            <View style={styles.suffixed}>
              <View style={styles.flex}>
                <TextField
                  value={form.rateText}
                  onChangeText={form.setRateText}
                  placeholder="12.5"
                  keyboardType="decimal-pad"
                  maxLength={6}
                  testID="terms-rate"
                />
              </View>
              <Text style={[typography.field, { color: colors.textSecondary }]}>%</Text>
            </View>
          </FormField>
          <FormField label={t('loans.paymentsLeft')}>
            <TextField
              value={form.leftText}
              onChangeText={form.setLeftText}
              placeholder="36"
              keyboardType="number-pad"
              maxLength={3}
              testID="terms-left"
            />
          </FormField>
        </View>
        {form.errors.rate && <FieldError text={t('loans.rateRequired')} />}
        {form.errors.payments && <FieldError text={t('loans.paymentsRequired')} />}

        <View style={[styles.toggle, { backgroundColor: colors.fieldBg }]}>
          <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
            {t('loans.vat')}
          </Text>
          <Switch
            value={form.vat}
            onValueChange={form.setVat}
            trackColor={{ true: colors.accent }}
            accessibilityLabel={t('loans.vat')}
            testID="terms-vat"
          />
        </View>

        {preview && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="terms-preview"
          >
            <Text style={[typography.label, { color: colors.accent }]}>
              {t('loans.fromNext', { date: formatDayMonth(form.firstDueOn, language) })}
            </Text>
            <PreviewRow
              label={t('loans.monthlyPayment')}
              value={change(amount(preview.before.payment), amount(preview.after.payment))}
            />
            <PreviewRow
              label={t('loans.interestLeft')}
              value={change(
                t('loans.approx', { amount: amount(preview.before.interest) }),
                t('loans.approx', { amount: amount(preview.after.interest) }),
              )}
            />
            <PreviewRow
              label={t('loans.ends')}
              value={change(ends(preview.before.lastDueOn), ends(preview.after.lastDueOn))}
            />
          </View>
        )}
        <Notice text={t('loans.paidRowsKeep')} />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </View>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.previewRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[typography.amountRow, styles.value, { color: colors.textPrimary }]}>
        {value}
      </Text>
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
  content: {
    gap: spacing.xl,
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
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  preview: {
    gap: spacing.sm,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
  previewRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
