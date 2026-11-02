import { router } from 'expo-router';
import { ActionSheetIOS } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

import { useOccurrenceActions } from './use-occurrence-actions';

/** Fixed amounts confirm in 1 tap; varying amounts and exchanges need the sheet (Flow 4 A). */
export const confirmsInOneTap = (entry: DayEntry) =>
  !entry.amountVaries && entry.kind !== 'exchange';

/**
 * What a row in an entry list does (Flow 2 C, Flow 5 C): tap opens the Edit sheet; long press is
 * Edit · Duplicate to today · Delete; delete has Undo. A balance adjustment can only be deleted.
 * A scheduled row opens the Confirm sheet; its menu is Confirm · Skip once · Edit · Delete (Flow 4 E).
 */
export function useEntryActions() {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  const occurrences = useOccurrenceActions();

  /** Swipe ← on a scheduled occurrence of a series: Skip this one · Delete this and future. */
  const removeOccurrence = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [t('ledger.skipThis'), t('ledger.deleteFuture'), t('edit.cancel')],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (index) => {
        if (index === 0) void occurrences.skip(entry);
        if (index === 1) {
          void services.deleteThisAndFuture(entry.id).then((undo) =>
            toast.show({
              message: t('ledger.deleted'),
              icon: 'trash',
              action: undo
                ? { label: t('quickAdd.undo'), onPress: () => void services.restoreSeries(undo) }
                : undefined,
            }),
          );
        }
      },
    );

  /** A scheduled loan payment: the loan owns its plan, so only this one can be skipped. */
  const removeLoanPayment = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [t('loans.skipLoan'), t('edit.cancel')], cancelButtonIndex: 1 },
      (index) => index === 0 && void occurrences.skip(entry),
    );

  const remove = async (entry: DayEntry) => {
    // Deleting a purchase removes its asset and loan too (Flow 6 H): not from a row.
    if (entry.kind === 'asset_purchase') return openAsset(entry);
    if (entry.status === 'scheduled' && entry.kind === 'loan_payment') {
      return removeLoanPayment(entry);
    }
    if (entry.status === 'scheduled' && entry.scheduleId) return removeOccurrence(entry);
    await services.deleteEntry(entry.id);
    toast.show({
      message: t('ledger.deleted'),
      icon: 'trash',
      action: { label: t('quickAdd.undo'), onPress: () => void services.restoreEntry(entry.id) },
    });
  };

  const duplicate = async (entry: DayEntry) => {
    await services.duplicateTransaction(entry.id);
    toast.show({ message: t('edit.duplicated') });
  };

  const edit = (entry: DayEntry) =>
    router.push({ pathname: '/entry/[id]', params: { id: entry.id } });
  const openConfirm = (entry: DayEntry) =>
    router.push({ pathname: '/confirm', params: { id: entry.id } });

  const loanMenu = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [t('confirm.title'), t('confirm.skipOnce'), t('edit.cancel')],
        cancelButtonIndex: 2,
      },
      (index) => {
        if (index === 0) void occurrences.confirm(entry);
        if (index === 1) void occurrences.skip(entry);
      },
    );

  const scheduledMenu = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          t('confirm.title'),
          t('confirm.skipOnce'),
          t('edit.menuEdit'),
          ...(entry.scheduleId ? [t('ledger.editSeries')] : []),
          t('ledger.delete'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: entry.scheduleId ? 4 : 3,
        cancelButtonIndex: entry.scheduleId ? 5 : 4,
      },
      (index) => {
        if (index === 0) {
          if (confirmsInOneTap(entry)) void occurrences.confirm(entry);
          else openConfirm(entry);
        }
        if (index === 1) void occurrences.skip(entry);
        if (index === 2) edit(entry);
        const series = entry.scheduleId ? 1 : 0;
        if (series && index === 3) {
          router.push({ pathname: '/entry/[id]', params: { id: entry.id, mode: 'series' } });
        }
        if (index === 3 + series) void remove(entry);
      },
    );

  // Flow 6 H: a purchase has no form; it opens its asset (the purchase sheet comes next).
  const openAsset = (entry: DayEntry) =>
    router.navigate({ pathname: '/accounts/[id]', params: { id: entry.toAccount?.id ?? '' } });

  const menu = (entry: DayEntry) => {
    if (entry.kind === 'asset_purchase') return openAsset(entry);
    if (entry.status === 'scheduled') {
      return entry.kind === 'loan_payment' ? loanMenu(entry) : scheduledMenu(entry);
    }
    // Adjustments and posted loan payments have no form: they can only be deleted.
    if (entry.kind === 'adjustment' || entry.kind === 'loan_payment') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [t('ledger.delete'), t('edit.cancel')],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
        },
        (index) => index === 0 && void remove(entry),
      );
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          t('edit.menuEdit'),
          t('edit.menuDuplicate'),
          t('ledger.delete'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0) edit(entry);
        if (index === 1) void duplicate(entry);
        if (index === 2) void remove(entry);
      },
    );
  };

  const open = (entry: DayEntry) => {
    if (entry.status === 'scheduled') return openConfirm(entry);
    if (entry.kind === 'adjustment' || entry.kind === 'loan_payment') return menu(entry);
    if (entry.kind === 'asset_purchase') return openAsset(entry);
    edit(entry);
  };

  return { open, menu, duplicate, remove };
}
