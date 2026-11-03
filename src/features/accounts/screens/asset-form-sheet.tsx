import { router } from 'expo-router';
import { ActionSheetIOS, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ASSET_KIND_ICON, type AssetEdit } from '@/application/assets';
import type { Account } from '@/domain/accounts';
import { ACCOUNT_FORM_CURRENCIES } from '@/shared/account-form';
import { dateOfDay, dayOfDate } from '@/shared/format';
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
  LinkButton,
  LockedCurrency,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { type AssetFormKind, type AssetSubmission, useAssetForm } from '../hooks/use-asset-form';

type AssetFormSheetProps = {
  nameError: string | null;
  onCancel: () => void;
  /** New asset or money lent (Flow 5 B). */
  onSubmit?: (submission: AssetSubmission) => void;
  /** Editing a saved one (Flow 5 H): no value (Revalue, Repayment do that); currency once used. */
  saved?: { account: Account; currencyLocked: boolean };
  onSave?: (edit: AssetEdit) => void;
};

const KINDS: readonly AssetFormKind[] = ['vehicle', 'real_estate', 'lending', 'other'];
// Money lent stays money lent once saved (its entries are lending ones), and the others stay assets.
const SAVED_KINDS = KINDS.filter((kind) => kind !== 'lending');

/** Flow 5 B · Asset: kind, your estimate, and what it cost (optional); or money lent. */
export function AssetFormSheet({
  nameError,
  onCancel,
  onSubmit,
  saved,
  onSave,
}: AssetFormSheetProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const form = useAssetForm(saved?.account);
  const { values: v, set } = form;

  function save() {
    if (saved) {
      const edit = form.edit();
      if (edit) onSave?.(edit);
      return;
    }
    const submission = form.draft();
    if (submission) onSubmit?.(submission);
  }

  function chooseFrom() {
    const options = [...form.sources.map((a) => a.name), t('lending.oldLoan'), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('lending.lentFrom'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index < form.sources.length) set.from(form.sources[index]!.id);
        else if (index === form.sources.length) set.from(null);
      },
    );
  }

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={onCancel} testID="asset-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {saved ? t('accounts.editTitle', { name: saved.account.name }) : t('assets.title')}
        </Text>
        <HeaderButton
          label={t(saved ? 'accountForm.save' : 'accountForm.add')}
          bold
          disabled={!form.canAdd}
          onPress={save}
          testID="asset-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={styles.content}
        testID="asset-form"
      >
        <FormField label={t('accountForm.name')} flex={0}>
          <TextField
            value={v.name}
            onChangeText={set.name}
            placeholder={form.lending ? t('lending.namePlaceholder') : 'Mazda CX-5'}
            maxLength={40}
            testID="asset-name"
          />
        </FormField>
        {nameError && <FieldError text={nameError} testID="asset-name-error" />}
        {!(saved && form.lending) && (
          <FormField label={t('assets.kind')} flex={0}>
            <SegmentedControl
              options={(saved ? SAVED_KINDS : KINDS).map((kind) => ({
                value: kind,
                label: t(`assets.kind_${kind}`),
              }))}
              value={v.kind}
              onChange={set.kind}
              testID="asset-kind"
            />
          </FormField>
        )}
        {form.lending && (
          <FormField label={t('lending.borrower')} flex={0}>
            <TextField
              value={v.borrower}
              onChangeText={set.borrower}
              placeholder="Juan"
              maxLength={40}
              testID="lending-borrower"
            />
            {form.errors.borrower && <FieldError text={t('lending.borrowerRequired')} />}
          </FormField>
        )}
        <FormField label={t('accountForm.currency')} flex={0}>
          {saved?.currencyLocked ? (
            <LockedCurrency currency={v.currency} reason={t('accounts.currencyLocked')} />
          ) : (
            <SegmentedControl
              options={ACCOUNT_FORM_CURRENCIES.map((code) => ({ value: code, label: code }))}
              value={v.currency}
              onChange={set.currency}
              testID="asset-currency"
            />
          )}
        </FormField>
        {saved ? (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t(form.lending ? 'lending.editValueHint' : 'assets.editValueHint')}
          </Text>
        ) : (
          <FormField
            label={t(form.lending ? 'lending.owedToYou' : 'assets.currentValue')}
            hint={form.lending ? undefined : t('assets.yourEstimate')}
            flex={0}
          >
            <AmountInput
              value={v.valueText}
              onChangeText={set.valueText}
              currency={v.currency}
              accessibilityLabel={t(form.lending ? 'lending.owedToYou' : 'assets.currentValue')}
              testID="asset-value-input"
            />
            {!form.lending && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('accountForm.notIncome')}
              </Text>
            )}
          </FormField>
        )}
        {form.errors.value && <FieldError text={t('assets.valueRequired')} />}
        {form.lending ? (
          <>
            <FormField label={t('lending.rate')} hint={t('accountForm.optional')} flex={0}>
              <TextField
                value={v.rateText}
                onChangeText={set.rateText}
                placeholder="10"
                keyboardType="decimal-pad"
                maxLength={6}
                testID="lending-rate"
              />
              {form.errors.rate && <FieldError text={t('loans.rateRequired')} />}
            </FormField>
            <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
              <View style={styles.toggle}>
                <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
                  {t('lending.expected')}
                </Text>
                <Switch
                  value={v.expects}
                  onValueChange={set.expects}
                  trackColor={{ true: colors.accent }}
                  accessibilityLabel={t('lending.expected')}
                  testID="lending-expects"
                />
              </View>
              {v.expects && (
                <DetailRow icon="calendar-range" label={t('lending.repayOn')}>
                  <DateTimeField
                    mode="date"
                    value={dateOfDay(v.repayOn)}
                    label={t('lending.repayOn')}
                    onChange={(value) => set.repayOn(dayOfDate(value))}
                    testID="lending-repay-on"
                  />
                </DetailRow>
              )}
              {!saved && (
                <DetailRow
                  icon="landmark"
                  label={t('lending.lentFrom')}
                  value={form.from?.name ?? t('lending.oldLoan')}
                  onPress={chooseFrom}
                  testID="lending-from"
                />
              )}
            </View>
            {!saved && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t(form.from ? 'lending.fromHint' : 'lending.oldLoanHint')}
              </Text>
            )}
          </>
        ) : (
          <>
            <FormField label={t('assets.purchasePrice')} hint={t('accountForm.optional')} flex={0}>
              <AmountInput
                value={v.priceText}
                onChangeText={set.priceText}
                currency={v.currency}
                compact
                accessibilityLabel={t('assets.purchasePrice')}
                testID="asset-price"
              />
            </FormField>
            {form.hasPrice && (
              <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
                <DetailRow icon="calendar-range" label={t('assets.acquiredOn')}>
                  <DateTimeField
                    mode="date"
                    value={dateOfDay(v.acquiredOn)}
                    label={t('assets.acquiredOn')}
                    onChange={(value) => set.acquiredOn(dayOfDate(value))}
                    testID="asset-acquired"
                  />
                </DetailRow>
              </View>
            )}
          </>
        )}
        <FormField label={t('accountForm.iconColor')} flex={0}>
          <View style={styles.look}>
            <CategoryIcon icon={ASSET_KIND_ICON[v.kind]} color={v.color} />
            <View style={styles.flex}>
              <ColorSwatches value={v.color} onChange={set.color} />
            </View>
          </View>
        </FormField>
        {!form.lending && !saved && (
          <LinkButton
            icon="arrow-right"
            label={t('assets.boughtNow')}
            onPress={() => router.replace('/asset-purchase')}
            testID="asset-purchase-link"
          />
        )}
        <Button
          label={t(saved ? 'accountForm.save' : form.lending ? 'lending.add' : 'assets.add')}
          icon={saved ? 'check' : 'plus'}
          onPress={save}
          testID="asset-add"
        />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </>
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
  content: {
    gap: spacing.xl + 4,
    padding: spacing.gutter + 4,
    paddingBottom: 48,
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
  look: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  flex: {
    flex: 1,
  },
});
