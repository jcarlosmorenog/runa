import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { money } from '@/domain/money';
import type { AssetView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import {
  dateOfDay,
  dayOfDate,
  formatAmount,
  formatDayMonth,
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

/** Flow 5 G · Revalue: the new estimate, a date and a note; a preview of the change. */
export function AssetRevalueSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const view = useObservable(services.ledger.asset(id));
  return view ? <AssetRevalueForm view={view} /> : null;
}

function AssetRevalueForm({ view }: { view: AssetView }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const today = services.calendar.today();
  const { account, value } = view;
  const [valueText, setValueText] = useState('');
  const [day, setDay] = useState<LocalDate>(today);
  const [note, setNote] = useState('');

  const typed = parseAmountInput(valueText, account.currency);
  const difference = typed ? money(typed.amountMinor - value.amountMinor, account.currency) : null;
  const changed = !!difference && difference.amountMinor !== 0;

  async function save() {
    if (!typed || !changed) return;
    const revalued = await services.revalueAsset({
      id: services.newId(),
      accountId: account.id,
      value: typed,
      occurredOn: day,
      note,
    });
    router.back();
    if (!revalued) return;
    toast.show({
      message: t('invest.revalued'),
      icon: 'check',
      action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(revalued.id) },
    });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="asset-revalue-cancel"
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
          testID="asset-revalue-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="asset-revalue-sheet"
      >
        <FormField label={t('assets.newValue')} hint={t('assets.yourEstimate')} flex={0}>
          <AmountInput
            value={valueText}
            onChangeText={setValueText}
            currency={account.currency}
            placeholder={formatAmount(value, 'negativeOnly')}
            accessibilityLabel={t('assets.newValue')}
            testID="asset-revalue-value"
          />
        </FormField>
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <DetailRow icon="calendar-range" label={t('invest.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(day)}
              label={t('invest.date')}
              onChange={(picked) => {
                const chosen = dayOfDate(picked);
                setDay(chosen > today ? today : chosen);
              }}
              testID="asset-revalue-date"
            />
          </DetailRow>
        </View>
        <FormField label={t('assets.note')} hint={t('accountForm.optional')} flex={0}>
          <TextField
            value={note}
            onChangeText={setNote}
            placeholder={t('assets.notePlaceholder')}
            maxLength={60}
            testID="asset-revalue-note"
          />
        </FormField>
        {changed && typed && difference && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="asset-revalue-preview"
          >
            <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
              {t('invest.revaluePreview', {
                from: formatAmount(value, 'negativeOnly'),
                to: formatAmount(typed, 'negativeOnly'),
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
  preview: {
    gap: spacing.xs,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
});
