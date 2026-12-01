import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import { useObservable } from '@/shared/use-observable';
import { Button, spacing, typography, useTheme } from '@/ui';

/**
 * Flow 9 K · Sign out. Nothing waiting: "Your data stays safe on the server. This iPhone will be
 * cleared." With waiting changes: Sync and sign out (not offline) · Sign out anyway (they're lost).
 * Without a session (it ended, or this iPhone never signed in) syncing can't work: only Sign out
 * anyway, with the count of what will be lost.
 */
export function SignOutSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const online = useSyncStatus((s) => s.online);
  const waiting = useObservable(services.sync.pendingCount()) ?? 0;
  const signedIn = !!useObservable(services.auth?.user() ?? NONE);
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    router.dismissAll();
    await services.signOut();
  };

  const syncThenSignOut = async () => {
    setBusy(true);
    try {
      await services.syncNow();
      if ((await services.sync.pendingCount().get()) === 0) await signOut();
    } catch {
      // The status card says what happened; nothing is lost.
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]} testID="sign-out">
      <Text
        accessibilityRole="header"
        style={[typography.title, styles.center, { color: colors.textPrimary }]}
      >
        {waiting > 0 ? t('sync.pendingTitle', { count: waiting }) : t('sync.signOutTitle')}
      </Text>
      <Text style={[typography.body, styles.center, { color: colors.textSecondary }]}>
        {waiting > 0 ? t('sync.lost', { count: waiting }) : t('sync.signOutBody')}
      </Text>
      {waiting > 0 && signedIn && (
        <Button
          label={online ? t('sync.syncAndSignOut') : t('sync.youreOffline')}
          icon="refresh-cw"
          disabled={!online || busy}
          onPress={() => void syncThenSignOut()}
          testID="sign-out-sync"
        />
      )}
      <Button
        label={waiting > 0 ? t('sync.signOutAnyway') : t('sync.signOut')}
        icon="log-out"
        variant="danger"
        disabled={busy}
        onPress={() => void signOut()}
        testID="sign-out-confirm"
      />
      <Button
        label={t('sync.cancel')}
        variant="secondary"
        onPress={() => router.back()}
        testID="sign-out-cancel"
      />
    </View>
  );
}

const NONE = { get: async () => null, observe: () => () => {} };

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.md,
    padding: spacing.gutter,
    paddingTop: spacing.xl,
  },
  center: {
    textAlign: 'center',
  },
});
