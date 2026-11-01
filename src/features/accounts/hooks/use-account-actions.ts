import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useServices } from '@/di';
import type { AccountDetail } from '@/domain/ports';
import { useQuickAddRequest, type QuickAddRequest } from '@/shared/quick-add-request';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

/** Flow 5 C, H: the detail's quick-add buttons and its ⋯ menu (Edit · Adjust balance · Archive / Delete). */
export function useAccountActions(detail: AccountDetail | null | undefined) {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  const id = detail?.account.id ?? '';
  const name = detail?.account.name ?? '';

  /** Expense · Income · Transfer: the Ledger's quick add with this account preselected. */
  function quickAdd(kind: QuickAddRequest['kind']) {
    useQuickAddRequest.getState().ask({ kind, accountId: id });
    router.navigate('/');
  }

  const edit = () => router.push({ pathname: '/account/edit', params: { id } });
  const adjust = () => router.push({ pathname: '/account/adjust', params: { id } });

  function archive() {
    if (!detail) return;
    if (detail.balance.amountMinor !== 0) {
      router.push({ pathname: '/account/archive', params: { id } });
      return;
    }
    Alert.alert(t('accounts.archiveTitle', { name }), t('accounts.archiveMessage'), [
      { text: t('edit.cancel'), style: 'cancel' },
      {
        text: t('accounts.archiveConfirm'),
        onPress: async () => {
          await services.archiveAccount(id);
          router.back();
          toast.show({ message: t('accounts.archivedToast', { name }), icon: 'archive' });
        },
      },
    ]);
  }

  function remove() {
    Alert.alert(t('accounts.deleteTitle', { name }), t('accounts.deleteMessage'), [
      { text: t('edit.cancel'), style: 'cancel' },
      {
        text: t('accounts.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          await services.deleteAccount(id);
          router.back();
          toast.show({ message: t('accounts.deletedToast', { name }), icon: 'trash' });
        },
      },
    ]);
  }

  /** Accounts with entries are archived; never-used ones are deleted instead. */
  const canEdit =
    detail?.account.type === 'cash' ||
    detail?.account.type === 'bank' ||
    detail?.account.type === 'credit_card';
  return { quickAdd, edit, adjust, archive, remove, canEdit, hasEntries: !!detail?.hasEntries };
}
