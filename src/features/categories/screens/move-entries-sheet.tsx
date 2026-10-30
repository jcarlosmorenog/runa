import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import type { CategoryType } from '@/domain/categories';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { CategoryPicker, spacing, useTheme, useToast } from '@/ui';

import { useCategoryActions } from '../hooks/use-category-actions';

/** Flow 7 D, "Move entries to…": pick a category of the same type, then the deletion happens. */
export function MoveEntriesSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id, type } = useLocalSearchParams<{ id: string; type: CategoryType }>();
  const { usage } = useCategoryActions();
  const all = useObservable(services.ledger.categories(type ?? 'expense')) ?? [];
  const source = all.find((c) => c.id === id);
  // Not itself or its own subcategories: they are being deleted.
  const targets = all.filter((c) => c.id !== id && c.parentId !== id);

  async function moveTo(targetId: string) {
    const target = targets.find((c) => c.id === targetId);
    if (!target || !id) return;
    const entries = [id, ...all.filter((c) => c.parentId === id).map((c) => c.id)].reduce(
      (n, cid) => n + (usage[cid]?.entries ?? 0),
      0,
    );
    const deletion = await services.deleteCategory(id, { moveTo: targetId });
    router.dismissTo('/settings/categories');
    toast.show({
      message: t('categories.moved', { count: entries, name: target.name }),
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.restoreCategoryDeletion(deletion),
      },
    });
  }

  if (!source) return null;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="move-entries"
    >
      <CategoryPicker categories={targets} recentIds={[]} onSelect={(cid) => void moveTo(cid)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 2,
  },
});
