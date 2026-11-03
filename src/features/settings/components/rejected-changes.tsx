import { router } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { formatAmount, formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import { useObservable } from '@/shared/use-observable';
import { Button, Surface, spacing, typography, useTheme, useToast } from '@/ui';

/**
 * Flow 9 H · A change was rejected: each refused entry with Retry · Edit entry · Discard change
 * (red, confirmed: it leaves this iPhone too).
 */
export function RejectedChanges() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const rejected = useObservable(services.settings.setting('syncRejected')) ?? [];
  const entries = useObservable(services.ledger.unsyncedEntries()) ?? [];
  if (rejected.length === 0) return null;

  const discard = (entity: (typeof rejected)[number]['entity'], id: string) =>
    Alert.alert(t('sync.discardTitle'), t('sync.discardBody'), [
      { text: t('sync.cancel'), style: 'cancel' },
      {
        text: t('sync.discard'),
        style: 'destructive',
        onPress: async () => {
          await services.discardRejected({ entity, id });
          toast.show({ message: t('sync.discarded') });
        },
      },
    ]);

  return (
    <View style={styles.list} testID="sync-rejected">
      {rejected.map((rejection) => {
        const entry = entries.find((e) => e.id === rejection.id);
        const line = entry
          ? [
              t(`export.kind_${entry.kind}`),
              entry.category?.name,
              formatAmount(
                { ...entry.amount, amountMinor: Math.abs(entry.amount.amountMinor) },
                'negativeOnly',
              ),
              formatDayMonth(entry.occurredOn, language),
            ]
              .filter(Boolean)
              .join(' · ')
          : `${rejection.entity} · ${rejection.id}`;
        return (
          <Surface key={`${rejection.entity}:${rejection.id}`}>
            <Text style={[typography.body, { color: colors.textPrimary }]}>{line}</Text>
            <View style={styles.actions}>
              <Button
                label={t('sync.retry')}
                variant="secondary"
                onPress={() => useSyncStatus.getState().actions.syncNow?.()}
                testID={`sync-rejected-retry-${rejection.id}`}
              />
              {entry && (
                <Button
                  label={t('sync.editEntry')}
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/entry/[id]', params: { id: entry.id } })}
                  testID={`sync-rejected-edit-${rejection.id}`}
                />
              )}
              <Button
                label={t('sync.discard')}
                variant="danger"
                onPress={() => discard(rejection.entity, rejection.id)}
                testID={`sync-rejected-discard-${rejection.id}`}
              />
            </View>
          </Surface>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  actions: {
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
