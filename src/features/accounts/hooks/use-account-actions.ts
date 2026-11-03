import { router } from 'expo-router';
import { Alert } from 'react-native';

import { useServices } from '@/di';
import type { AccountDetail } from '@/domain/ports';
import { useQuickAddRequest, type QuickAddRequest } from '@/shared/quick-add-request';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

const EDITABLE = new Set(['cash', 'bank', 'credit_card', 'investment', 'asset']);

/**
 * Flow 5 C, E, H: the detail's quick-add buttons and its ⋯ menu (Edit · Adjust balance · Archive /
 * Delete; loans: Edit terms · Archive at 0 / Delete before any payment). Accounts with entries are
 * archived; never-used ones are deleted instead.
 */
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
  /** Flow 5 G: the sale goes and the asset is open again. */
  async function undoSale(saleId: string) {
    await services.undoAssetSale({ id: saleId, accountId: id });
    toast.show({ message: t('assets.saleUndone', { name }), icon: 'rotate-ccw' });
  }

  /** Flow 5 F: Add money / Withdraw on an investment. */
  const moveMoney = (mode: 'add' | 'withdraw') =>
    router.push({ pathname: '/account/move', params: { id, mode } });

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

  const editTerms = () => router.push({ pathname: '/account/loan-terms', params: { id } });

  /** A loan with no payments made yet goes with its scheduled payments. */
  function removeLoan() {
    Alert.alert(t('accounts.deleteTitle', { name }), t('loans.deleteMessage'), [
      { text: t('edit.cancel'), style: 'cancel' },
      {
        text: t('accounts.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          await services.deleteLoan(id);
          router.back();
          toast.show({ message: t('accounts.deletedToast', { name }), icon: 'trash' });
        },
      },
    ]);
  }

  // Loans change with Edit terms (Flow 5 E) instead.
  const canEdit = !!detail && EDITABLE.has(detail.account.type);
  return {
    quickAdd,
    edit,
    adjust,
    moveMoney,
    undoSale,
    archive,
    remove,
    editTerms,
    removeLoan,
    canEdit,
    hasEntries: !!detail?.hasEntries,
  };
}
