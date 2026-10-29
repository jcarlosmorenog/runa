import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AccountPicker, spacing, useTheme } from '@/ui';

import { useTransferForm } from '../hooks/use-transfer-form';
import { useLedgerStore } from '../state/ledger-store';

/** Sheet behind Paid from / Received in, and a transfer's From / To (`?side=to`). */
export function AccountPickerSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const { ledger } = useServices();
  const { side } = useLocalSearchParams<{ side?: 'from' | 'to' }>();
  const kind = useLedgerStore((s) => s.kind);
  const setAccountId = useLedgerStore((s) => s.setAccountId);
  const setToAccountId = useLedgerStore((s) => s.setToAccountId);
  const { from, to } = useTransferForm();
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
        selectedId={picksTo ? to?.id : from?.id}
        // The other side of a transfer can't be picked again (Flow 3 A).
        disabledId={isTransfer ? (picksTo ? from?.id : to?.id) : undefined}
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
