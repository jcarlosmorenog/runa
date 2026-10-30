import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { CategoryPicker, spacing, useTheme } from '@/ui';

import { useSelectCreated } from '../hooks/use-select-created';
import { useDraftStore } from '../state/use-draft-store';

/** Sheet behind quick add's Category: only categories of the selected type, hidden ones left out. */
export function CategoryPickerSheet() {
  const { colors } = useTheme();
  const { ledger } = useServices();
  // The category sheet only opens from Expense / Income.
  const { useDraft } = useDraftStore();
  const kind = useDraft((s) => (s.kind === 'income' ? 'income' : 'expense'));
  const selected = useDraft((s) => s.category);
  const setCategory = useDraft((s) => s.setCategory);
  const recentIds = useObservable(ledger.recentCategoryIds(kind, 4)) ?? [];
  const list = useObservable(ledger.categories(kind)) ?? [];
  const { t } = useT();
  useSelectCreated(kind, setCategory);

  return (
    <ScrollView
      // Starts below the sheet's header instead of under it.
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID="category-picker"
    >
      <CategoryPicker
        categories={list}
        recentIds={recentIds}
        selectedId={selected?.id}
        create={{
          label: t('categories.newCategory'),
          onPress: () =>
            router.push({ pathname: '/category/new', params: { type: kind, from: 'picker' } }),
        }}
        onSelect={(id) => {
          const category = list.find((c) => c.id === id);
          if (!category) return;
          setCategory({ id, name: category.name, icon: category.icon, color: category.color });
          router.back();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 2,
  },
});
