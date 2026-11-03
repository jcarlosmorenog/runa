import { StatusBar } from 'expo-status-bar';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDeviceAuthKind, useServices } from '@/di';
import type { AppLock } from '@/domain/security';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { BrandMark, Icon, radius, spacing, typography, useTheme } from '@/ui';

import { useAppLockGate } from '../hooks/use-app-lock-gate';

/**
 * Flow 1 · App lock / Flow 9 D: an opaque cover over everything (open sheets too) while Runa is
 * locked or out of the foreground, so the app switcher never shows amounts.
 */
export function AppLockGate() {
  const services = useServices();
  const lock = useObservable(services.settings.setting('appLock'));
  return lock === undefined ? null : <LockCover lock={lock} />;
}

function LockCover({ lock }: { lock: AppLock | null }) {
  const { colors } = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const kind = useDeviceAuthKind();
  const { locked, covered, phase, retry } = useAppLockGate(lock);
  const visible = locked || covered;
  const method = t(
    `security.method_${kind === 'face_id' || kind === 'touch_id' ? kind : 'passcode'}`,
  );

  return (
    <Modal
      visible={visible}
      animationType="none"
      presentationStyle="overFullScreen"
      statusBarTranslucent
    >
      <View
        style={[
          styles.screen,
          {
            backgroundColor: colors.lockBg,
            paddingTop: insets.top,
            paddingBottom: insets.bottom + spacing.lg,
          },
        ]}
        testID="app-lock"
      >
        <StatusBar style="light" />
        <View style={styles.top}>
          <BrandMark size={76} />
          <Text
            accessibilityRole="header"
            style={[typography.title, styles.title, { color: colors.lockText }]}
          >
            {locked ? t('security.locked') : t('security.contentHidden')}
          </Text>
          {locked && phase === 'failed' && (
            <View style={[styles.pill, { backgroundColor: colors.lockErrorBg }]}>
              <Icon name="circle-alert" size={16} color={colors.lockErrorIcon} />
              <Text style={[typography.field, { color: colors.lockErrorText }]}>
                {t('security.notRecognized', { method })}
              </Text>
            </View>
          )}
        </View>
        {locked && phase === 'prompting' && kind === 'face_id' && (
          <Text style={[typography.field, styles.center, { color: colors.lockTextDim }]}>
            {t('security.looking')}
          </Text>
        )}
        {locked && phase !== 'prompting' && (
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={retry}
              style={({ pressed }) => [
                styles.primary,
                { backgroundColor: colors.lockText },
                pressed && styles.pressed,
              ]}
              testID="app-lock-retry"
            >
              <Icon
                name={kind === 'touch_id' ? 'fingerprint-pattern' : 'scan-face'}
                size={20}
                color={colors.lockBg}
              />
              <Text style={[typography.headline, { color: colors.lockBg }]}>
                {t('security.tryAgain')}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={retry}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              testID="app-lock-passcode"
            >
              <Text style={[typography.headline, { color: colors.lockLink }]}>
                {t('security.usePasscode')}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutter + 4,
  },
  top: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: '28%',
  },
  title: {
    textAlign: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: 54,
    borderRadius: 15,
  },
  link: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  pressed: {
    opacity: 0.7,
  },
});
