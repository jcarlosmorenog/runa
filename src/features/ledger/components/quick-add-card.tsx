import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/shared/i18n';
import {
  AmountInput,
  Button,
  CategoryIcon,
  PickerField,
  SegmentedControl,
  Surface,
  TextField,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useQuickAdd } from '../hooks/use-quick-add';
import type { EntryKind } from '../state/ledger-store';

const DESCRIPTION_MAX = 80;

/** Flow 2 B, inline on the Ledger: amount + account + category → Add. Transfer joins with Flow 3. */
export function QuickAddCard() {
  const { colors } = useTheme();
  const { t } = useT();
  const { draft, account, canAdd, buttonLabel, scheduleNote, add } = useQuickAdd();
  const kinds: { value: EntryKind; label: string }[] = [
    { value: 'expense', label: t('quickAdd.expense') },
    { value: 'income', label: t('quickAdd.income') },
  ];

  return (
    <Surface testID="quick-add">
      <SegmentedControl options={kinds} value={draft.kind} onChange={draft.setKind} testID="kind" />
      {account && (
        <AmountInput
          value={draft.amountText}
          onChangeText={draft.setAmountText}
          currency={account.currency}
          accessibilityLabel={t('quickAdd.amount')}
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
          onPress={() => router.push('/pick-account')}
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
      <TextField
        value={draft.description}
        onChangeText={draft.setDescription}
        placeholder={t('quickAdd.description')}
        icon="text-align-start"
        maxLength={DESCRIPTION_MAX}
        testID="description"
      />
      {scheduleNote && (
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{scheduleNote}</Text>
      )}
      <Button label={buttonLabel} icon="plus" disabled={!canAdd} onPress={add} testID="add-entry" />
    </Surface>
  );
}

const styles = StyleSheet.create({
  pickers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
});
