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

  const remove = async (entry: DayEntry) => {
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

  const scheduledMenu = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          t('confirm.title'),
          t('confirm.skipOnce'),
          t('edit.menuEdit'),
          t('ledger.delete'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: 3,
        cancelButtonIndex: 4,
      },
      (index) => {
        if (index === 0) {
          if (confirmsInOneTap(entry)) void occurrences.confirm(entry);
          else openConfirm(entry);
        }
        if (index === 1) void occurrences.skip(entry);
        if (index === 2) edit(entry);
        if (index === 3) void remove(entry);
      },
    );

  const menu = (entry: DayEntry) => {
    if (entry.status === 'scheduled') return scheduledMenu(entry);
    if (entry.kind === 'adjustment') {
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
    if (entry.kind === 'adjustment') return menu(entry);
    if (entry.status === 'scheduled') return openConfirm(entry);
    edit(entry);
  };

  return { open, menu, duplicate, remove };
}
