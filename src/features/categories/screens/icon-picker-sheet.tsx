import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useT } from '@/shared/i18n';
import { ICON_GROUPS, IconGrid, TextField, spacing, typography, useTheme } from '@/ui';

import { useCategoryForm } from '../state/category-form-store';

/** Flow 7 B: the full icon sheet (search, ~80 Lucide icons in groups). */
export function IconPickerSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const icon = useCategoryForm((s) => s.icon);
  const color = useCategoryForm((s) => s.color);
  const set = useCategoryForm((s) => s.set);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const choose = (name: string) => {
    set({ icon: name });
    router.back();
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="icon-picker"
    >
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('categories.searchIcons')}
        icon="search"
        background="surface"
      />
      {ICON_GROUPS.map(({ group, icons }) => {
        const label = t(`categories.group.${group}`);
        const shown = q
          ? icons.filter((name) => name.includes(q) || label.toLowerCase().includes(q))
          : icons;
        if (shown.length === 0) return null;
        return (
          <View key={group} style={styles.group}>
            <Text
              accessibilityRole="header"
              style={[typography.label, { color: colors.textSecondary }]}
            >
              {label}
            </Text>
            <IconGrid icons={shown} value={icon} color={color} onChange={choose} />
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.gutter,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 3,
  },
  group: {
    gap: spacing.md,
  },
});
