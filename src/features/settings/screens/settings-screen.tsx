import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { useServices } from '@/di';
import { seriesProgress } from '@/domain/schedules';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { DetailRow, ListDivider, SectionLabel, Surface, spacing, useTheme } from '@/ui';

/** Settings (Flow 9). For now General → Categories, Recurring and Exchange rates; the rest arrives with M3. */
export function SettingsScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const { ledger } = useServices();
  const count = [
    ...(useObservable(ledger.allCategories('expense')) ?? []),
    ...(useObservable(ledger.allCategories('income')) ?? []),
  ].filter((c) => !c.builtIn).length;
  // Active series, as the Recurring list counts them.
  const recurring = (useObservable(ledger.allSeries()) ?? []).filter(
    (s) => s.entries.length > 0 && seriesProgress(s.schedule, s.entries, null).left !== 0,
  ).length;
  const manualRates = (useObservable(ledger.rates()) ?? []).filter(
    (r) => r.source === 'manual',
  ).length;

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
        <ListDivider inset={spacing.gutter + 30 + spacing.xl} />
        <DetailRow
          icon="repeat"
          label={t('settings.recurring')}
          value={String(recurring)}
          onPress={() => router.push('/settings/recurring')}
          testID="settings-recurring"
        />
        <ListDivider inset={spacing.gutter + 30 + spacing.xl} />
        <DetailRow
          icon="arrow-left-right"
          label={t('settings.rates')}
          value={
            manualRates > 0
              ? t('rates.rowValueManual', { count: manualRates })
              : t('rates.rowValue')
          }
          onPress={() => router.push('/settings/rates')}
          testID="settings-rates"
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
