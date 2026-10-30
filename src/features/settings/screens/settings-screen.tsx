import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { DetailRow, SectionLabel, Surface, spacing, useTheme } from '@/ui';

/** Settings (Flow 9). For now only General → Categories; the rest arrives with M3. */
export function SettingsScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const { ledger } = useServices();
  const count = [
    ...(useObservable(ledger.allCategories('expense')) ?? []),
    ...(useObservable(ledger.allCategories('income')) ?? []),
  ].filter((c) => !c.builtIn).length;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="settings"
    >
      <SectionLabel>{t('settings.general')}</SectionLabel>
      <Surface padded={false}>
        <DetailRow
          icon="tag"
          label={t('settings.categories')}
          value={String(count)}
          onPress={() => router.push('/settings/categories')}
          testID="settings-categories"
        />
      </Surface>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.gutter * 4,
  },
});
