import { router } from 'expo-router';
import { ActionSheetIOS } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

/**
 * What a row in an entry list does (Flow 2 C, Flow 5 C): tap opens the Edit sheet; long press is
 * Edit · Duplicate to today · Delete; delete has Undo. A balance adjustment can only be deleted.
 */
export function useEntryActions() {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();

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

  const menu = (entry: DayEntry) => {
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
        if (index === 0) open(entry);
        if (index === 1) void duplicate(entry);
        if (index === 2) void remove(entry);
      },
    );
  };

  const open = (entry: DayEntry) => {
    if (entry.kind === 'adjustment') return menu(entry);
    router.push({ pathname: '/entry/[id]', params: { id: entry.id } });
  };

  return { open, menu, duplicate, remove };
}
