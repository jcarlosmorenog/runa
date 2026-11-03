import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { useServices } from '@/di';
import { formatMoment } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import { Button, LinkButton, spacing, typography, useTheme } from '@/ui';

import { SyncStatusCard } from '../components/sync-status-card';

/** Flow 9 H1 · Sync status sheet (from the chip): status, Last synced, Sync now, settings link. */
export function SyncStatusSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const status = useSyncStatus();
  const today = services.calendar.today();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
      testID="sync-sheet"
    >
      <SyncStatusCard />
      <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
        {status.lastSyncedAt
          ? t('sync.lastSynced', { time: formatMoment(status.lastSyncedAt, today, language) })
          : t('sync.neverSynced')}
      </Text>
      <Button
        label={status.online ? t('sync.syncNow') : t('sync.youreOffline')}
        icon="refresh-cw"
        disabled={!status.online || status.running}
        onPress={() => status.actions.syncNow?.()}
        testID="sync-now"
      />
      <LinkButton
        label={t('sync.settingsLink')}
        onPress={() => router.replace('/settings/sync')}
        testID="sync-settings-link"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    padding: spacing.gutter,
  },
  center: {
    textAlign: 'center',
  },
});
