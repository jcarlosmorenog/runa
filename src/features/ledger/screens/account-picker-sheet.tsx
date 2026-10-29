import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { useObservable } from '@/shared/use-observable';
import { AccountPicker, spacing, useTheme } from '@/ui';

import { useQuickAdd } from '../hooks/use-quick-add';

/** Sheet behind quick add's Paid from / Received in. */
export function AccountPickerSheet() {
  const { colors } = useTheme();
  const { ledger } = useServices();
  const { account, draft } = useQuickAdd();
  const balances = useObservable(ledger.accountBalances()) ?? [];

  return (
    <ScrollView
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="account-picker"
    >
      <AccountPicker
        accounts={balances}
        selectedId={account?.id}
        onSelect={(id) => {
          draft.setAccountId(id);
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
