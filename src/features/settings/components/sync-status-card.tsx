import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { formatMoment } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { type SyncChipState, syncChipState, useSyncStatus } from '@/shared/sync-status';
import { Button, Icon, type IconName, radius, spacing, typography, useTheme, useToast } from '@/ui';

const ICONS: Record<SyncChipState, IconName> = {
  synced: 'cloud-check',
  syncing: 'refresh-cw',
  waiting: 'cloud-upload',
  offline: 'cloud-off',
  error: 'cloud-alert',
};

/** Where an outdated app is updated (Flow 9 H · App too old). */
const APP_STORE_URL = 'itms-apps://apps.apple.com';

/**
 * Flow 9 H · status card: Synced (green) · Syncing (blue) · Offline (gray, not an error) · or one
 * red problem that says what happened and what to do, with Copy details.
 */
export function SyncStatusCard() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const status = useSyncStatus();
  const today = services.calendar.today();
  const state = syncChipState(status);
  const time = status.lastSyncedAt ? formatMoment(status.lastSyncedAt, today, language) : null;
  const tone = {
    synced: { bg: colors.accentSoft, fg: colors.accent },
    syncing: { bg: colors.fieldBg, fg: colors.textPrimary },
    waiting: { bg: colors.fieldBg, fg: colors.textPrimary },
    offline: { bg: colors.fieldBg, fg: colors.textSecondary },
    error: { bg: colors.expenseSoft, fg: colors.expense },
  }[state];
  const rejectedCount = (useObservable(services.settings.setting('syncRejected')) ?? []).length;

  const [title, body] = (() => {
    switch (state) {
      case 'error':
        return [
          t(`sync.problem_${status.problem!}_title`, { count: rejectedCount }),
          t(`sync.problem_${status.problem!}`),
        ];
      case 'offline':
        return [t('sync.offline'), t('sync.offlineBody', { count: status.waiting })];
      case 'syncing':
      case 'waiting':
        return [
          t('sync.syncing'),
          status.waiting > 0
            ? t('sync.syncingBody', { count: status.waiting })
            : t('sync.syncingNothing'),
        ];
      default:
        return [t('sync.synced'), time ? t('sync.syncedBody', { time }) : t('sync.syncedNever')];
    }
  })();

  const copyDetails = async () => {
    const at = status.problemAt ?? Date.now();
    await services.clipboard.copy(
      t('sync.details', {
        code: status.problem ?? state,
        time: `${new Date(at).toISOString()}`,
      }),
    );
    toast.show({ message: t('sync.copied') });
  };

  return (
    <View
      style={[styles.card, { backgroundColor: tone.bg }]}
      accessible={state !== 'error'}
      testID={`sync-status-${state}`}
    >
      <View style={styles.head}>
        <Icon name={ICONS[state]} size={20} color={tone.fg} />
        <View style={styles.flex}>
          <Text style={[typography.headline, { color: tone.fg }]}>{title}</Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{body}</Text>
        </View>
      </View>
      {state === 'error' && (
        <View style={styles.actions}>
          {status.problem === 'unauthorized' && (
            <Button
              label={t('sync.signIn')}
              icon="mail"
              onPress={() => router.push('/reauth')}
              testID="sync-sign-in"
            />
          )}
          {status.problem === 'unavailable' && (
            <Button
              label={t('sync.retry')}
              icon="refresh-cw"
              variant="secondary"
              onPress={() => status.actions.syncNow?.()}
              testID="sync-retry"
            />
          )}
          {status.problem === 'version' && (
            <Button
              label={t('sync.appStore')}
              icon="external-link"
              onPress={() => void Linking.openURL(APP_STORE_URL)}
              testID="sync-app-store"
            />
          )}
          <Button
            label={t('sync.copyDetails')}
            icon="copy"
            variant="secondary"
            onPress={() => void copyDetails()}
            testID="sync-copy-details"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.field,
  },
  head: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actions: {
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
