import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { INSTALLMENT_CHOICES, MAX_INSTALLMENTS, MIN_INSTALLMENTS } from '@/domain/finance';
import type { Money } from '@/domain/money';
import type { LocalDate } from '@/domain/time';
import { formatAmount, formatMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { TextField, radius, spacing, typography, useTheme } from '@/ui';

type InstallmentsFieldProps = {
  /** null = paid at once. */
  months: number | null;
  onChange: (months: number | null) => void;
  firstStatement: LocalDate;
  /** The purchase amount, once typed. */
  amount: Money | null;
  /** Split amounts for the preview, when months and amount are valid. */
  amounts: readonly Money[] | null;
};

/**
 * Flow 2 B · Pay in installments (card expenses only): toggle → 3 · 6 · 9 · 12 · 18 · 24 · Custom,
 * a live preview and a reminder that the whole amount counts this month (R14).
 */
export function InstallmentsField({
  months,
  onChange,
  firstStatement,
  amount,
  amounts,
}: InstallmentsFieldProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const on = months !== null;
  const [custom, setCustom] = useState(false);
  const [customText, setCustomText] = useState('');
  const isCustom = custom || (on && !INSTALLMENT_CHOICES.includes(months as never));
  const money = (value: Money) => `${value.currency} ${formatAmount(value, 'negativeOnly')}`;

  return (
    <View style={styles.block} testID="installments">
      <View style={styles.toggle}>
        <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
          {t('quickAdd.installments')}
        </Text>
        <Switch
          value={on}
          onValueChange={(value) => {
            setCustom(false);
            onChange(value ? 12 : null);
          }}
          trackColor={{ true: colors.accent }}
          accessibilityLabel={t('quickAdd.installments')}
          testID="installments-toggle"
        />
      </View>
      {on && (
        <>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {INSTALLMENT_CHOICES.map((choice) => {
              const selected = !isCustom && months === choice;
              return (
                <Pressable
                  key={choice}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={t('quickAdd.installmentsChip', { count: choice })}
                  onPress={() => {
                    setCustom(false);
                    onChange(choice);
                  }}
                  testID={`installments-${choice}`}
                  style={[
                    styles.chip,
                    { backgroundColor: selected ? colors.accent : colors.fieldBg },
                  ]}
                >
                  <Text
                    style={[
                      typography.field,
                      { color: selected ? colors.onColor : colors.textPrimary },
                    ]}
                  >
                    {choice}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: isCustom }}
              onPress={() => {
                setCustom(true);
                const typed = Number(customText);
                onChange(Number.isInteger(typed) && typed > 0 ? typed : 0);
              }}
              testID="installments-custom"
              style={[styles.chip, { backgroundColor: isCustom ? colors.accent : colors.fieldBg }]}
            >
              <Text
                style={[
                  typography.field,
                  { color: isCustom ? colors.onColor : colors.textPrimary },
                ]}
              >
                {t('quickAdd.installmentsCustom')}
              </Text>
            </Pressable>
          </View>
          {isCustom && (
            <TextField
              value={customText}
              onChangeText={(text) => {
                const digits = text.replace(/\D/g, '').slice(0, 2);
                setCustomText(digits);
                onChange(digits ? Number(digits) : 0);
              }}
              placeholder={`${t('quickAdd.installmentsMonths')} · ${t('quickAdd.installmentsMonthsHint')}`}
              keyboardType="number-pad"
              maxLength={2}
              testID="installments-months"
            />
          )}
          {amounts && months && months >= MIN_INSTALLMENTS && months <= MAX_INSTALLMENTS ? (
            <Text
              style={[typography.subhead, { color: colors.textPrimary }]}
              testID="installments-preview"
            >
              {t('quickAdd.installmentsPreview', {
                count: months,
                amount: money(amounts[0]!),
                month: formatMonth(firstStatement, language),
              })}
            </Text>
          ) : null}
          {amount && amount.amountMinor > 0 && (
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('quickAdd.installmentsCaption', { amount: money(amount) })}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.md,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
  },
  flex: {
    flex: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minWidth: 44,
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
