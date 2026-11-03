import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { InvestmentDraft, InvestmentEdit } from '@/application/investments';
import type { Account } from '@/domain/accounts';
import { ACCOUNT_FORM_CURRENCIES } from '@/shared/account-form';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  AmountInput,
  Button,
  CategoryIcon,
  ColorSwatches,
  FieldError,
  FormField,
  HeaderButton,
  Icon,
  KeyboardDoneBar,
  LockedCurrency,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useInvestmentForm } from '../hooks/use-investment-form';

type InvestmentFormSheetProps = {
  nameError: string | null;
  onCancel: () => void;
  /** A new investment (Flow 5 B). */
  onSubmit?: (draft: InvestmentDraft) => void;
  /** Editing a saved one (Flow 5 H): no holdings or value; currency locked once used. */
  saved?: { account: Account; currencyLocked: boolean };
  onSave?: (edit: InvestmentEdit) => void;
};

/** Flow 5 B · Investment: holdings (symbol, quantity, average cost, price) + cash, or one total. */
export function InvestmentFormSheet({
  nameError,
  onCancel,
  onSubmit,
  saved,
  onSave,
}: InvestmentFormSheetProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const form = useInvestmentForm(saved?.account);
  const { values: v, set } = form;

  function save() {
    if (saved) {
      const edit = form.edit();
      if (edit) onSave?.(edit);
      return;
    }
    const draft = form.draft();
    if (draft) onSubmit?.(draft);
  }

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={onCancel} testID="investment-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {saved ? t('accounts.editTitle', { name: saved.account.name }) : t('invest.title')}
        </Text>
        <HeaderButton
          label={t(saved ? 'accountForm.save' : 'accountForm.add')}
          bold
          disabled={!form.canAdd}
          onPress={save}
          testID="investment-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={styles.content}
        testID="investment-form"
      >
        <FormField label={t('accountForm.name')} flex={0}>
          <TextField
            value={v.name}
            onChangeText={set.name}
            placeholder="Schwab"
            maxLength={40}
            testID="investment-name"
          />
        </FormField>
        {nameError && <FieldError text={nameError} testID="investment-name-error" />}
        <View style={styles.pair}>
          <FormField label={t('invest.institution')} hint={t('accountForm.optional')} flex={2}>
            <TextField
              value={v.institution}
              onChangeText={set.institution}
              placeholder="Charles Schwab"
              maxLength={40}
              testID="investment-institution"
            />
          </FormField>
          <FormField label={t('accountForm.currency')}>
            {saved?.currencyLocked ? (
              <LockedCurrency currency={v.currency} reason={t('accounts.currencyLocked')} />
            ) : (
              <SegmentedControl
                options={ACCOUNT_FORM_CURRENCIES.map((code) => ({ value: code, label: code }))}
                value={v.currency}
                onChange={set.currency}
                testID="investment-currency"
              />
            )}
          </FormField>
        </View>
        {saved ? (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t(v.trackBy === 'holdings' ? 'invest.editHoldingsHint' : 'invest.editTotalHint')}
          </Text>
        ) : (
          <>
            <FormField label={t('invest.trackBy')} flex={0}>
              <SegmentedControl
                options={[
                  { value: 'holdings', label: t('invest.trackHoldings') },
                  { value: 'total', label: t('invest.trackTotal') },
                ]}
                value={v.trackBy}
                onChange={set.trackBy}
                testID="investment-track"
              />
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t(v.trackBy === 'holdings' ? 'invest.trackHoldingsHint' : 'invest.trackTotalHint')}
              </Text>
            </FormField>

            {v.trackBy === 'holdings' &&
              form.holdings.map(({ row, value }, index) => (
                <View
                  key={row.key}
                  style={[styles.holding, { borderColor: colors.border }]}
                  testID={`investment-holding-${index}`}
                >
                  <View style={styles.pair}>
                    <FormField label={t('invest.symbol')}>
                      <TextField
                        value={row.symbol}
                        onChangeText={(symbol) => form.updateHolding(row.key, { symbol })}
                        autoCapitalize="characters"
                        placeholder="NVDA"
                        maxLength={12}
                        testID={`investment-symbol-${index}`}
                      />
                    </FormField>
                    <FormField label={t('invest.quantity')}>
                      <TextField
                        value={row.quantity}
                        onChangeText={(quantity) => form.updateHolding(row.key, { quantity })}
                        placeholder="10"
                        keyboardType="decimal-pad"
                        maxLength={14}
                        testID={`investment-quantity-${index}`}
                      />
                    </FormField>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('invest.removeHolding')}
                      onPress={() => form.removeHolding(row.key)}
                      hitSlop={8}
                      style={styles.remove}
                    >
                      <Icon name="trash" size={18} color={colors.expense} />
                    </Pressable>
                  </View>
                  <View style={styles.pair}>
                    <FormField label={t('invest.averageCost')}>
                      <TextField
                        value={row.averageCost}
                        onChangeText={(averageCost) => form.updateHolding(row.key, { averageCost })}
                        placeholder="180.00"
                        keyboardType="decimal-pad"
                        maxLength={14}
                        testID={`investment-cost-${index}`}
                      />
                    </FormField>
                    <FormField label={t('invest.price')}>
                      <TextField
                        value={row.price}
                        onChangeText={(price) => form.updateHolding(row.key, { price })}
                        placeholder="198.00"
                        keyboardType="decimal-pad"
                        maxLength={14}
                        testID={`investment-price-${index}`}
                      />
                    </FormField>
                  </View>
                  {value && (
                    <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                      {t('invest.holdingValue', {
                        amount: `${value.currency} ${formatAmount(value, 'negativeOnly')}`,
                      })}
                    </Text>
                  )}
                </View>
              ))}
            {v.trackBy === 'holdings' && (
              <Pressable
                accessibilityRole="button"
                onPress={form.addHolding}
                style={styles.add}
                testID="investment-add-holding"
              >
                <Icon name="circle-plus" size={18} color={colors.accent} />
                <Text style={[typography.body, { color: colors.accent }]}>
                  {t('invest.addHolding')}
                </Text>
              </Pressable>
            )}
            {form.errors.holdings && <FieldError text={t('invest.holdingRequired')} />}
            {form.errors.duplicate && <FieldError text={t('invest.duplicateSymbol')} />}

            <FormField
              label={t(v.trackBy === 'holdings' ? 'invest.cashInAccount' : 'invest.currentValue')}
              hint={v.trackBy === 'holdings' ? t('accountForm.optional') : undefined}
              flex={0}
            >
              <AmountInput
                value={v.cashText}
                onChangeText={set.cashText}
                currency={v.currency}
                accessibilityLabel={t(
                  v.trackBy === 'holdings' ? 'invest.cashInAccount' : 'invest.currentValue',
                )}
                testID="investment-cash"
              />
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('accountForm.notIncome')}
              </Text>
            </FormField>
          </>
        )}

        <FormField label={t('accountForm.iconColor')} flex={0}>
          <View style={styles.look}>
            <CategoryIcon icon="chart-line" color={v.color} />
            <View style={styles.flex}>
              <ColorSwatches value={v.color} onChange={set.color} />
            </View>
          </View>
        </FormField>

        <Button
          label={t(saved ? 'accountForm.save' : 'invest.add')}
          icon={saved ? 'check' : 'plus'}
          onPress={save}
          testID="investment-add"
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
  pair: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  holding: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  remove: {
    minHeight: 44,
    justifyContent: 'center',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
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
