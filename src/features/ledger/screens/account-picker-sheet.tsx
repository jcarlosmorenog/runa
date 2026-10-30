import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AccountPicker, spacing, useTheme } from '@/ui';

import { useTransferForm } from '../hooks/use-transfer-form';
import { useDraftStore } from '../state/use-draft-store';

/** Sheet behind Paid from / Received in, and a transfer's From / To (`?side=to`). */
export function AccountPickerSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const { ledger } = useServices();
  const { side } = useLocalSearchParams<{ side?: 'from' | 'to' }>();
  const { useDraft, isEdit } = useDraftStore();
  const kind = useDraft((s) => s.kind);
  const setAccountId = useDraft((s) => s.setAccountId);
  const setToAccountId = useDraft((s) => s.setToAccountId);
  // Quick add resolves defaults (last used, last target); the Edit sheet has explicit ids.
  const quickAdd = useTransferForm();
  const draftFrom = useDraft((s) => s.accountId);
  const draftTo = useDraft((s) => s.toAccountId);
  const fromId = isEdit ? draftFrom : quickAdd.from?.id;
  const toId = isEdit ? draftTo : quickAdd.to?.id;
  const balances = useObservable(ledger.accountBalances()) ?? [];
  const isTransfer = kind === 'transfer';
  const picksTo = side === 'to';

  return (
    <ScrollView
      // Starts below the sheet's header instead of under it.
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="account-picker"
    >
      <AccountPicker
        accounts={balances}
        selectedId={(picksTo ? toId : fromId) ?? undefined}
        // The other side of a transfer can't be picked again (Flow 3 A).
        disabledId={isTransfer ? ((picksTo ? fromId : toId) ?? undefined) : undefined}
        footnote={isTransfer ? t('pickers.movementsFootnote') : undefined}
        onSelect={(id) => {
          (picksTo ? setToAccountId : setAccountId)(id);
          router.back();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: spacing.gutter * 2,
  },
});
