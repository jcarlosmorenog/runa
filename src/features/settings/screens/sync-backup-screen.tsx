import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import {
  Button,
  DetailRow,
  Icon,
  SectionLabel,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { RejectedChanges } from '../components/rejected-changes';
import { SyncStatusCard } from '../components/sync-status-card';

type SyncBackupProps = {
  /** Waiting entries as Ledger rows (the Ledger feature, composed by the route). */
  waiting: ReactNode;
};

/**
 * Flow 9 H2 · Sync & backup: status card, Sync now, refused and waiting changes, backups, Export.
 * Without a backend: "On this iPhone only" + Export.
 */
export function SyncBackupScreen({ waiting }: SyncBackupProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const status = useSyncStatus();
  const local = services.backend === 'none';

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="sync-backup"
    >
      {local ? (
        <View style={[styles.local, { backgroundColor: colors.fieldBg }]} testID="sync-local">
          <Icon name="smartphone" size={20} color={colors.textSecondary} />
          <View style={styles.flex}>
            <Text style={[typography.headline, { color: colors.textPrimary }]}>
              {t('sync.localTitle')}
            </Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('sync.localBody')}
            </Text>
          </View>
        </View>
      ) : (
        <>
          <SyncStatusCard />
          <Button
            label={status.online ? t('sync.syncNow') : t('sync.youreOffline')}
            icon="refresh-cw"
            variant="secondary"
            disabled={!status.online || status.running || !status.enabled}
            onPress={() => status.actions.syncNow?.()}
            testID="sync-backup-now"
          />
          <RejectedChanges />
          {status.waiting > 0 && (
            <View>
              <SectionLabel>{t('sync.waiting', { count: status.waiting })}</SectionLabel>
              {waiting}
              <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
                {t('sync.waitingOther')}
              </Text>
            </View>
          )}
          <View>
            <SectionLabel>{t('sync.backups')}</SectionLabel>
            <Surface padded={false}>
              <DetailRow
                icon="database-backup"
                tile="green"
                label={t('sync.backupNightly')}
                testID="sync-backups"
              />
            </Surface>
            <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
              {t('sync.backupCaption')}
            </Text>
          </View>
        </>
      )}
      <View>
        <SectionLabel>{t('sync.data')}</SectionLabel>
        <Surface padded={false}>
          <DetailRow
            icon="share"
            tile="blue"
            label={t('export.title')}
            value={t('export.rowValue')}
            onPress={() => router.push('/settings/export')}
            testID="sync-export"
          />
        </Surface>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  local: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.field,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
