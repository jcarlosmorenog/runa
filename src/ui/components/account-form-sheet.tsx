import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { AccountDraftKind } from '@/domain/accounts';
import { ACCOUNT_FORM_CURRENCIES, type AccountFields, useAccountForm } from '@/shared/account-form';
import { useT } from '@/shared/i18n';

import { radius, spacing, typography, useTheme } from '../tokens';
import { AmountInput } from './amount-input';
import { Button } from './button';
import { CategoryIcon } from './category-icon';
import { ColorSwatches } from './color-swatches';
import { DayPickerField } from './day-picker-field';
import { FieldError } from './detail-row';
import { HeaderButton } from './header-button';
import { Icon } from '../primitives/icon';
import { KeyboardDoneBar } from './keyboard-done-bar';
import { Notice } from './notice';
import { SegmentedControl } from './segmented-control';
import { TextField } from './text-field';

type AccountFormSheetProps = {
  kind: AccountDraftKind;
  /** Editing an account added in setup (before Finish); new otherwise. */
  initial?: AccountFields;
  /** Editing a saved account (Flow 5 H): no balance fields; the currency locks once it's used. */
  saved?: { currencyLocked: boolean };
  /** e.g. a duplicate name found on save. */
  nameError?: string | null;
  onCancel: () => void;
  onSubmit: (fields: AccountFields) => void;
  onDelete?: () => void;
};

/** The Cash & Bank and Credit card sheets (Flow 1 step "Accounts", Flow 5 B). */
export function AccountFormSheet({
  kind,
  initial,
  saved,
  nameError,
  onCancel,
  onSubmit,
  onDelete,
}: AccountFormSheetProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const form = useAccountForm(kind, initial);
  const { values: v, set, errors, isCard } = form;
  const editing = !!initial;

  function save() {
    const fields = form.submit();
    if (fields) onSubmit(fields);
  }

  const currencies = ACCOUNT_FORM_CURRENCIES.map((code) => ({ value: code, label: code }));
  const nameMessage = nameError ?? (errors.name ? t('accountForm.nameRequired') : null);

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={onCancel} testID="account-cancel" />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, { color: colors.textPrimary }]}
        >
          {saved && initial
            ? t('accounts.editTitle', { name: initial.name })
            : t(isCard ? 'accountForm.card' : 'accountForm.cashBank')}
        </Text>
        <HeaderButton
          label={t(editing ? 'accountForm.save' : 'accountForm.add')}
          bold
          disabled={!v.name.trim()}
          onPress={save}
          testID="account-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={styles.content}
        testID="account-form"
      >
        <View style={styles.pair}>
          <Field label={t('accountForm.name')} flex={2}>
            <TextField
              value={v.name}
              onChangeText={set.name}
              placeholder={t('accountForm.name')}
              maxLength={40}
              testID="account-name"
            />
          </Field>
          {isCard && (
            <Field label={t('accountForm.last4')}>
              <TextField
                value={v.last4}
                onChangeText={set.last4}
                placeholder="0000"
                maxLength={4}
                keyboardType="number-pad"
                testID="account-last4"
              />
            </Field>
          )}
        </View>
        {nameMessage && <FieldError text={nameMessage} testID="account-name-error" />}
        {errors.last4 && <FieldError text={t('accountForm.last4Digits')} />}

        {!isCard && (
          <Field label={t('accountForm.bank')} hint={t('accountForm.optional')}>
            <TextField
              value={v.institution}
              onChangeText={set.institution}
              placeholder={t('accountForm.bank')}
              maxLength={40}
              testID="account-bank"
            />
          </Field>
        )}

        <View style={styles.pair}>
          <Field label={t('accountForm.currency')}>
            {saved?.currencyLocked ? (
              <View
                accessible
                accessibilityLabel={`${v.currency}. ${t('accounts.currencyLocked')}`}
                style={[styles.locked, { backgroundColor: colors.fieldBg }]}
              >
                <Text style={[typography.field, styles.flex, { color: colors.textSecondary }]}>
                  {v.currency}
                </Text>
                <Icon name="lock" size={14} color={colors.textTertiary} />
              </View>
            ) : (
              <SegmentedControl
                options={currencies}
                value={v.currency}
                onChange={set.currency}
                testID="account-currency"
              />
            )}
          </Field>
          {isCard && (
            <Field label={t('accountForm.limit')}>
              <AmountInput
                value={v.limitText}
                onChangeText={set.limitText}
                currency={v.currency}
                accessibilityLabel={t('accountForm.limit')}
                compact
                testID="account-limit"
              />
            </Field>
          )}
        </View>

        {isCard && (
          <>
            <View style={styles.pair}>
              <DayPickerField
                label={t('accountForm.cutDay')}
                placeholder="—"
                value={v.statementDay}
                onChange={set.statementDay}
                testID="account-cut-day"
              />
              <DayPickerField
                label={t('accountForm.dueDay')}
                placeholder="—"
                value={v.dueDay}
                onChange={set.dueDay}
                testID="account-due-day"
              />
            </View>
            {errors.days && (
              <FieldError text={t('accountForm.dayRequired')} testID="account-days-error" />
            )}
          </>
        )}

        {saved?.currencyLocked && (
          <Text style={[typography.subhead, { color: colors.textTertiary }]}>
            {t('accounts.currencyLocked')}
          </Text>
        )}

        {!saved && (
          <Field label={t(isCard ? 'accountForm.owed' : 'accountForm.balance')}>
            <AmountInput
              value={v.balanceText}
              onChangeText={set.balanceText}
              currency={v.currency}
              accessibilityLabel={t(isCard ? 'accountForm.owed' : 'accountForm.balance')}
              testID="account-balance"
            />
            <Notice text={t('accountForm.notIncome')} />
          </Field>
        )}

        {isCard ? (
          !saved && (
            <Field label={t('accountForm.statement')} hint={t('accountForm.optional')}>
              <AmountInput
                value={v.statementText}
                onChangeText={set.statementText}
                currency={v.currency}
                accessibilityLabel={t('accountForm.statement')}
                compact
                testID="account-statement"
              />
            </Field>
          )
        ) : (
          <Field label={t('accountForm.iconColor')}>
            <View style={styles.look}>
              <CategoryIcon icon={form.icon} color={v.color} />
              <View style={styles.flex}>
                <ColorSwatches value={v.color} onChange={set.color} />
              </View>
            </View>
          </Field>
        )}

        <View style={styles.actions}>
          <Button
            label={t(editing ? 'accountForm.save' : 'accountForm.addAccount')}
            icon={editing ? 'check' : 'plus'}
            onPress={save}
            testID="account-add"
          />
          {onDelete && (
            <Button
              label={t('accountForm.deleteAccount')}
              icon="trash"
              variant="danger"
              onPress={onDelete}
              testID="account-delete"
            />
          )}
        </View>
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} />
    </>
  );
}

type FieldProps = { label: string; hint?: string; flex?: number; children: ReactNode };

/** A labeled form field (label · optional hint, then the control). */
export function Field({ label, hint, flex = 1, children }: FieldProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, { flex }]}>
      <View style={styles.fieldLabel}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
        {hint && <Text style={[typography.subhead, { color: colors.textTertiary }]}>{hint}</Text>}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    ...typography.headline,
    flexShrink: 1,
    textAlign: 'center',
    marginHorizontal: spacing.md,
  },
  content: {
    gap: spacing.xl + 4,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
  },
  flex: {
    flex: 1,
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  field: {
    gap: spacing.sm,
  },
  fieldLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  look: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
