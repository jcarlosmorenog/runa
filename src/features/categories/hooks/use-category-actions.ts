import { router } from 'expo-router';
import { ActionSheetIOS } from 'react-native';

import { useServices } from '@/di';
import type { Category } from '@/domain/categories';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

/** Hide, Unhide and Delete for a category (Flow 7 D), shared by the list and the form. */
export function useCategoryActions() {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  const today = services.calendar.today();
  const usage = useObservable(services.ledger.categoryUsage(today)) ?? {};

  async function setHidden(category: Category, hidden: boolean) {
    await services.setCategoryHidden(category.id, hidden);
    toast.show({
      message: t(hidden ? 'categories.hiddenToast' : 'categories.unhiddenToast', {
        name: category.name,
      }),
      icon: hidden ? 'eye-off' : 'eye',
      action: hidden
        ? {
            label: t('quickAdd.undo'),
            onPress: () => void services.setCategoryHidden(category.id, false),
          }
        : undefined,
    });
  }

  async function deleteNow(category: Category, onDone?: () => void) {
    const deletion = await services.deleteCategory(category.id);
    onDone?.();
    toast.show({
      message: t('categories.deleted', { name: category.name }),
      icon: 'trash',
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.restoreCategoryDeletion(deletion),
      },
    });
  }

  /**
   * Unused: a plain confirm. Used: Move entries to… · Delete and leave uncategorized · Hide instead.
   * `children` are its subcategories (they go too). `onDone` runs after it's gone (closes a form).
   */
  function remove(category: Category, children: readonly Category[], onDone?: () => void) {
    const entries = [category, ...children].reduce((n, c) => n + (usage[c.id]?.entries ?? 0), 0);
    const subs = children.map((c) => c.name).join(', ');
    const title = t('categories.deleteTitle', { name: category.name });

    if (entries === 0) {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title,
          message: subs ? t('categories.deleteUnusedWithSubs', { subs }) : undefined,
          options: [t('categories.delete'), t('edit.cancel')],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
        },
        (index) => index === 0 && void deleteNow(category, onDone),
      );
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        message: subs
          ? t('categories.deleteUsedWithSubs', { count: entries, subs })
          : t('categories.deleteUsed', { count: entries }),
        options: [
          t('categories.moveEntries'),
          t('categories.leaveUncategorized'),
          t('categories.hideInstead'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0)
          router.push({
            pathname: '/category/move',
            params: { id: category.id, type: category.type },
          });
        if (index === 1) void deleteNow(category, onDone);
        if (index === 2) void setHidden(category, true).then(onDone);
      },
    );
  }

  /** Flow 7 C: removing a used subcategory hands its entries to the parent. */
  function removeSubcategory(sub: Category, parent: Category) {
    const entries = usage[sub.id]?.entries ?? 0;
    if (entries === 0) return void deleteNow(sub);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('categories.removeSubTitle', { name: sub.name }),
        message: t('categories.removeSubMessage', { count: entries, parent: parent.name }),
        options: [t('categories.remove'), t('edit.cancel')],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      async (index) => {
        if (index !== 0) return;
        const deletion = await services.deleteCategory(sub.id, { moveTo: parent.id });
        toast.show({
          message: t('categories.moved', { count: entries, name: parent.name }),
          action: {
            label: t('quickAdd.undo'),
            onPress: () => void services.restoreCategoryDeletion(deletion),
          },
        });
      },
    );
  }

  return { usage, setHidden, remove, removeSubcategory };
}
