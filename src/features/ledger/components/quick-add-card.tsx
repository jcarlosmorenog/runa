import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useQuickAddRequest } from '@/shared/quick-add-request';
import { parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  AmountInput,
  Button,
  CategoryIcon,
  Chip,
  PickerField,
  SegmentedControl,
  Surface,
  TextField,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useCategorySuggestion } from '../hooks/use-category-suggestion';
import { useLedgerDay } from '../hooks/use-ledger-day';
import { useQuickAdd } from '../hooks/use-quick-add';
import { useSeriesAdd } from '../hooks/use-series-add';
import { useTransferForm } from '../hooks/use-transfer-form';
import type { EntryKind } from '../state/ledger-store';
import { InstallmentsField } from './installments-field';
import { TransferFields } from './transfer-fields';

const DESCRIPTION_MAX = 80;

/** Flow 2 B + Flow 3, inline on the Ledger: Expense · Income · Transfer. */
export function QuickAddCard() {
  const { colors } = useTheme();
  const { t } = useT();
  const entry = useQuickAdd();
  const transfer = useTransferForm();
  const series = useSeriesAdd();
  const { day } = useLedgerDay();
  const { draft } = entry;
  const isTransfer = draft.kind === 'transfer';
  const form = isTransfer ? transfer : entry;
  // Another screen asked for quick add (Flow 1 All set, Flow 5 C): apply it, then focus the
  // amount by remounting it with autoFocus (the Ledger tab may already be mounted).
  const request = useQuickAddRequest((s) => s.request);
  const focusKey = useQuickAddRequest((s) => s.seq);
  useEffect(() => {
    if (!request) return;
    draft.setKind(request.kind);
    if (request.accountId) draft.setAccountId(request.accountId);
    useQuickAddRequest.getState().consume();
  }, [request, draft]);
  const kinds: { value: EntryKind; label: string }[] = [
    { value: 'expense', label: t('quickAdd.expense') },
    { value: 'income', label: t('quickAdd.income') },
    { value: 'transfer', label: t('quickAdd.transfer') },
  ];

  return (
    <Surface testID="quick-add">
      <SegmentedControl options={kinds} value={draft.kind} onChange={draft.setKind} testID="kind" />
      {isTransfer ? (
        <TransferFields form={transfer} focusKey={focusKey} />
      ) : (
        <EntryFields focusKey={focusKey} />
      )}
      <TextField
        value={draft.description}
        onChangeText={draft.setDescription}
        placeholder={t('quickAdd.description')}
        icon="text-align-start"
        maxLength={DESCRIPTION_MAX}
        testID="description"
      />
      {!isTransfer && <SuggestionChip />}
      {/* Repeat and MSI don't mix (Flow 4 D). */}
      {!isTransfer && entry.msi?.months ? (
        <Chip
          label={t('repeat.chip', { summary: t('repeat.notWithInstallments') })}
          icon="repeat"
          disabled
          onPress={() => {}}
          testID="repeat-chip"
        />
      ) : (
        <Chip
          label={series.chip}
          icon="repeat"
          onPress={() => router.push({ pathname: '/repeat', params: { start: day } })}
          testID="repeat-chip"
        />
      )}
      {form.scheduleNote && (
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {form.scheduleNote}
        </Text>
      )}
      <Button
        label={form.buttonLabel}
        icon={isTransfer ? 'arrow-left-right' : 'plus'}
        disabled={!form.canAdd}
        onPress={form.add}
        testID="add-entry"
      />
    </Surface>
  );
}

/** Expense / Income (Flow 2 B): amount, account, category. */
function EntryFields({ focusKey }: { focusKey: number }) {
  const { t } = useT();
  const { draft, account, msi } = useQuickAdd();
  return (
    <>
      {account && (
        <AmountInput
          value={draft.amountText}
          onChangeText={draft.setAmountText}
          currency={account.currency}
          accessibilityLabel={t('quickAdd.amount')}
          key={focusKey}
          autoFocus={focusKey > 0}
          testID="amount"
        />
      )}
      <View style={styles.pickers}>
        <PickerField
          label={t(draft.kind === 'expense' ? 'quickAdd.paidFrom' : 'quickAdd.receivedIn')}
          value={account?.name}
          placeholder={t('quickAdd.choose')}
          leading={
            account && <CategoryIcon icon={account.icon} color={account.color} size="tiny" />
          }
          onPress={() => router.push({ pathname: '/pick-account', params: { side: 'from' } })}
          testID="pick-account"
        />
        <PickerField
          label={t('quickAdd.category')}
          value={draft.category?.name}
          placeholder={t('quickAdd.choose')}
          leading={
            draft.category && (
              <CategoryIcon icon={draft.category.icon} color={draft.category.color} size="tiny" />
            )
          }
          onPress={() => router.push('/pick-category')}
          testID="pick-category"
        />
      </View>
      {msi && account && (
        <InstallmentsField
          months={msi.months}
          onChange={draft.setInstallments}
          firstStatement={msi.firstStatement}
          amount={parseAmountInput(draft.amountText, account.currency)}
          amounts={msi.amounts}
        />
      )}
    </>
  );
}

/** AI harness: the suggested category with where it came from and how sure; tap = use it. */
function SuggestionChip() {
  const { t } = useT();
  const { visible, suggestion, category, apply } = useCategorySuggestion();
  if (!visible || !suggestion || !category) return null;
  const percent = Math.round(suggestion.confidence * 100);
  return (
    <Chip
      label={category.name}
      tile={{ icon: category.icon, color: category.color }}
      tag={t('ai.tag', { percent })}
      accessibilityLabel={t('ai.suggestionA11y', { name: category.name, percent })}
      opensChoice={false}
      onPress={apply}
      testID="category-suggestion"
    />
  );
}

const styles = StyleSheet.create({
  pickers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
});
