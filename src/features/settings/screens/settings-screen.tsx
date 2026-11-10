import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useDeviceAuthKind, useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { DEFAULT_REMINDERS } from '@/domain/reminders';
import { seriesProgress } from '@/domain/schedules';
import { authPrompt } from '@/shared/auth-prompt';
import { useT } from '@/shared/i18n';
import { syncChipState, useSyncStatus } from '@/shared/sync-status';
import { useObservable } from '@/shared/use-observable';
import {
  AppHeader,
  DetailRow,
  ListDivider,
  SectionLabel,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { ProfileCard } from '../components/profile-card';
import { useDevices } from '../hooks/use-devices';
import { useNotificationPermission } from '../hooks/use-notification-permission';

const DIVIDER = spacing.gutter + 30 + spacing.xl;

/**
 * Settings (Flow 9 A): the tab header (ᚠ, sync chip) and the large title, then Profile · General ·
 * Privacy & security · Account (Sync & backup, Devices, Sign out) · Appearance, then the version.
 */
export function SettingsScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const { ledger, settings } = services;
  const baseCurrency = useObservable(settings.setting('baseCurrency')) ?? BASE_CURRENCY;
  const hideAmounts = !!useObservable(settings.setting('hideAmounts'));
  const aiSuggestions = useObservable(settings.setting('aiSuggestions')) !== false;
  const reminders = useObservable(settings.setting('reminders')) ?? DEFAULT_REMINDERS;
  const theme = useObservable(settings.setting('theme')) ?? 'system';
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
  const accounts = (useObservable(ledger.accountBalances()) ?? []).length;
  // Active series, as the Recurring list counts them.
  const recurring = (useObservable(ledger.allSeries()) ?? []).filter(
    (s) => s.entries.length > 0 && seriesProgress(s.schedule, s.entries, null).left !== 0,
  ).length;
  const manualRates = (useObservable(ledger.rates()) ?? []).filter(
    (r) => r.source === 'manual',
  ).length;
  const sync = useSyncStatus();
  const signedIn = !!useObservable(services.auth?.user() ?? NONE);
  // The session can end (expired, user removed) while sign-in stays locked to this email
  // (Flow 9 L): Sign out must stay reachable so another account can sign in.
  const signedInEmail = useObservable(settings.setting('signedInEmail'));
  const canSignOut = signedIn || !!signedInEmail;
  const devices = useDevices();
  const syncValue =
    services.backend === 'none'
      ? t('sync.localTitle')
      : t(`sync.chip_${syncChipState(sync)}`, { count: sync.waiting });

  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content} testID="settings">
        <Text
          accessibilityRole="header"
          style={[typography.largeTitle, styles.title, { color: colors.textPrimary }]}
        >
          {t('settings.title')}
        </Text>
        <View style={styles.profile}>
          <ProfileCard />
        </View>
        <SectionLabel>{t('settings.general')}</SectionLabel>
        <Surface padded={false}>
          <DetailRow
            icon="banknote"
            tile="green"
            label={t('settings.baseCurrency')}
            value={baseCurrency}
            testID="settings-base-currency"
          />
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="shapes"
            tile="orange"
            label={t('settings.categories')}
            value={String(count)}
            onPress={() => router.push('/settings/categories')}
            testID="settings-categories"
          />
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="landmark"
            tile="blue"
            label={t('settings.accounts')}
            value={String(accounts)}
            onPress={() => router.navigate('/accounts')}
            testID="settings-accounts"
          />
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="repeat"
            tile="purple"
            label={t('settings.recurring')}
            value={String(recurring)}
            onPress={() => router.push('/settings/recurring')}
            testID="settings-recurring"
          />
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="arrow-left-right"
            tile="teal"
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
            tile="slate"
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
          <ListDivider inset={DIVIDER} />
          <DetailRow icon="eye-off" tile="gray" label={t('security.hideAmounts')}>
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
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="bell"
            tile="pink"
            label={t('notifications.title')}
            value={t(remindersOn ? 'notifications.on' : 'notifications.off')}
            onPress={() => router.push('/settings/notifications')}
            testID="settings-notifications"
          />
        </Surface>
        <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
          {t('security.hideCaption')}
        </Text>

        <SectionLabel>{t('ai.section')}</SectionLabel>
        <Surface padded={false}>
          <DetailRow icon="sparkles" tile="purple" label={t('ai.toggle')}>
            <Switch
              value={aiSuggestions}
              onValueChange={(on) => void services.setAiSuggestions(on)}
              trackColor={{ true: colors.accent }}
              accessibilityLabel={t('ai.toggle')}
              testID="settings-ai-suggestions"
            />
          </DetailRow>
        </Surface>
        <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
          {t('ai.caption')}
        </Text>

        <SectionLabel>{t('sync.account')}</SectionLabel>
        <Surface padded={false}>
          <DetailRow
            icon={sync.problem ? 'cloud-alert' : 'cloud-check'}
            tile={sync.problem ? 'pink' : 'teal'}
            label={t('sync.title')}
            value={syncValue}
            danger={!!sync.problem}
            onPress={() => router.push('/settings/sync')}
            testID="settings-sync"
          />
          {signedIn && (
            <>
              <ListDivider inset={DIVIDER} />
              <DetailRow
                icon="smartphone"
                tile="blue"
                label={t('devices.title')}
                value={devices.state.status === 'ready' ? String(devices.state.devices.length) : ''}
                onPress={() => router.push('/settings/devices')}
                testID="settings-devices"
              />
            </>
          )}
          {canSignOut && (
            <>
              <ListDivider inset={DIVIDER} />
              <DetailRow
                icon="log-out"
                label={t('sync.signOut')}
                danger
                onPress={() => router.push('/sign-out')}
                testID="settings-sign-out"
              />
            </>
          )}
        </Surface>

        <SectionLabel>{t('settings.appearance')}</SectionLabel>
        <Surface padded={false}>
          <DetailRow
            icon="globe"
            tile="blue"
            label={t('settings.language')}
            value={t(`settings.language_${language}`)}
            onPress={() => void Linking.openSettings()}
            testID="settings-language"
          />
          <ListDivider inset={DIVIDER} />
          <DetailRow
            icon="contrast"
            tile="slate"
            label={t('settings.theme')}
            value={t(`settings.theme_${theme}`)}
            onPress={() => router.push('/settings/theme')}
            testID="settings-theme"
          />
        </Surface>

        <Text style={[typography.subhead, styles.footer, { color: colors.textSecondary }]}>
          {t('settings.version', { version: Constants.expoConfig?.version ?? '' })}
        </Text>
      </ScrollView>
    </View>
  );
}

const NONE = { get: async () => null, observe: () => () => {} };

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  title: {
    paddingTop: spacing.lg,
  },
  profile: {
    paddingTop: spacing.lg,
  },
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
