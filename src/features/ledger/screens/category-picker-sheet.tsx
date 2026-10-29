import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import type { Category } from '@/domain/categories';
import { useObservable } from '@/shared/use-observable';
import { CategoryPicker, spacing, useTheme } from '@/ui';

import { useLedgerStore } from '../state/ledger-store';

/** Sheet behind quick add's Category: only categories of the selected type, hidden ones left out. */
export function CategoryPickerSheet() {
  const { colors } = useTheme();
  const { categories, ledger } = useServices();
  const kind = useLedgerStore((s) => s.kind);
  const selected = useLedgerStore((s) => s.category);
  const setCategory = useLedgerStore((s) => s.setCategory);
  const recentIds = useObservable(ledger.recentCategoryIds(kind, 4)) ?? [];
  const [list, setList] = useState<Category[]>([]);

  useEffect(() => {
    let active = true;
    void categories.listCategories({ type: kind }).then((rows) => active && setList(rows));
    return () => {
      active = false;
    };
  }, [categories, kind]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      testID="category-picker"
    >
      <CategoryPicker
        categories={list}
        recentIds={recentIds}
        selectedId={selected?.id}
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
