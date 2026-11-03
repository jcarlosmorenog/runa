import { useEffect, useEffectEvent, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { SyncProgress } from '@/application/sync/sync-now';
import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { BrandMark, Button, spacing, typography, useTheme } from '@/ui';

/**
 * Flow 1 · 3 Restoring data: pulls everything before the Ledger, not cancellable; failure offers
 * Try again. When it ends the app moves on by itself (Ledger with data, else setup).
 */
export function RestoringScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const [progress, setProgress] = useState<SyncProgress>({});
  const [failed, setFailed] = useState(false);

  const restore = () => {
    services.restoreData(setProgress).catch(() => setFailed(true));
  };
  const start = useEffectEvent(restore);

  useEffect(() => {
    start();
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]} testID="restoring">
      <BrandMark size={64} />
      <Text accessibilityRole="header" style={[typography.title, { color: colors.textPrimary }]}>
        {t('signIn.restoringTitle')}
      </Text>
      {failed ? (
        <>
          <Text style={[typography.body, styles.center, { color: colors.expense }]}>
            {t('signIn.restoringFailed')}
          </Text>
          <Button
            label={t('signIn.tryAgain')}
            icon="refresh-cw"
            onPress={() => {
              setFailed(false);
              restore();
            }}
            testID="restoring-retry"
          />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.accent} />
          <Text
            accessibilityLiveRegion="polite"
            style={[typography.subhead, { color: colors.textSecondary }]}
            testID="restoring-counts"
          >
            {t('signIn.restoringCounts', {
              accounts: progress.account ?? 0,
              transactions: progress.transaction ?? 0,
            })}
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.gutter * 2,
  },
  center: {
    textAlign: 'center',
  },
});
