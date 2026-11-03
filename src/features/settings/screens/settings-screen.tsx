import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text } from 'react-native';

import { useDeviceAuthKind, useServices } from '@/di';
import { DEFAULT_REMINDERS } from '@/domain/reminders';
import { authPrompt } from '@/shared/auth-prompt';
import { seriesProgress } from '@/domain/schedules';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { DetailRow, ListDivider, SectionLabel, Surface, spacing, typography, useTheme } from '@/ui';

import { useNotificationPermission } from '../hooks/use-notification-permission';

/**
 * Settings (Flow 9 A): General (Categories, Recurring, Exchange rates) and Privacy & security (App
 * lock); the rest of Flow 9 arrives with M3.
 */
export function SettingsScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const { ledger, settings } = services;
  const hideAmounts = !!useObservable(settings.setting('hideAmounts'));
  const reminders = useObservable(settings.setting('reminders')) ?? DEFAULT_REMINDERS;
  const permission = useNotificationPermission().status;
  const remindersOn =
    permission === 'granted' && (reminders.dueDay.enabled || reminders.card.enabled);
  const kind = useDeviceAuthKind();
  const appLock = useObservable(settings.setting('appLock'));
  const method = t(
    `security.method_${kind === 'face_id' || kind === 'touch_id' ? kind : 'passcode'}`,
  );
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

      <SectionLabel>{t('settings.privacy')}</SectionLabel>
      <Surface padded={false}>
        <DetailRow
          icon="lock"
          label={t('security.appLock')}
          value={
            appLock?.enabled
              ? t('security.rowValue', {
                  method,
                  after: t(`security.after_${appLock.requireAfter}`),
                })
              : t('security.off')
          }
          onPress={() => router.push('/settings/app-lock')}
          testID="settings-app-lock"
        />
        <ListDivider inset={spacing.gutter + 30 + spacing.xl} />
        <DetailRow icon="eye-off" label={t('security.hideAmounts')}>
          <Switch
            value={hideAmounts}
            onValueChange={(on) =>
              void (on
                ? services.hideAmounts()
                : services.showAmounts(authPrompt(t, t('security.revealPrompt'))))
            }
            trackColor={{ true: colors.accent }}
            accessibilityLabel={t('security.hideAmounts')}
            testID="settings-hide-amounts"
          />
        </DetailRow>
        <ListDivider inset={spacing.gutter + 30 + spacing.xl} />
        <DetailRow
          icon="bell"
          label={t('notifications.title')}
          value={t(remindersOn ? 'notifications.on' : 'notifications.off')}
          onPress={() => router.push('/settings/notifications')}
          testID="settings-notifications"
        />
      </Surface>
      <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
        {t('security.hideCaption')}
      </Text>

      <SectionLabel>{t('export.data')}</SectionLabel>
      <Surface padded={false}>
        <DetailRow
          icon="share"
          label={t('export.title')}
          value={t('export.rowValue')}
          onPress={() => router.push('/settings/export')}
          testID="settings-export"
        />
      </Surface>
      <Text style={[typography.subhead, styles.footer, { color: colors.textSecondary }]}>
        {t('settings.version', { version: Constants.expoConfig?.version ?? '' })}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.gutter * 4,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  footer: {
    textAlign: 'center',
    paddingTop: spacing.xl * 2,
  },
});
