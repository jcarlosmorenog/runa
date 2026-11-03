import { Fragment, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useDeviceAuthKind, useServices } from '@/di';
import { APP_LOCK_OFF, REQUIRE_AFTER_SECONDS } from '@/domain/security';
import { authPrompt } from '@/shared/auth-prompt';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  DetailRow,
  Icon,
  LinkButton,
  ListDivider,
  MIN_TOUCH_TARGET,
  Notice,
  SectionLabel,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

/** Flow 9 D · App lock: Face ID on / off (asks once to turn on) and Require after. */
export function AppLockScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const kind = useDeviceAuthKind();
  const lock = useObservable(services.settings.setting('appLock')) ?? APP_LOCK_OFF;
  const [problem, setProblem] = useState<string | null>(null);
  const variant = kind === 'face_id' || kind === 'touch_id' ? kind : 'passcode';
  const method = t(`security.method_${variant}`);

  async function toggle(on: boolean) {
    setProblem(null);
    if (!on) return services.disableAppLock();
    const result = await services.enableAppLock(authPrompt(t, t('security.enablePrompt')));
    if (result === 'unavailable') setProblem(t('security.iosOff', { method }));
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="app-lock-settings"
    >
      <Surface padded={false}>
        <DetailRow
          icon={variant === 'touch_id' ? 'fingerprint-pattern' : 'scan-face'}
          label={method}
        >
          <Switch
            value={lock.enabled}
            onValueChange={(on) => void toggle(on)}
            disabled={kind === 'none'}
            trackColor={{ true: colors.accent }}
            accessibilityLabel={method}
            testID="app-lock-switch"
          />
        </DetailRow>
      </Surface>
      <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
        {kind === 'none' ? t('security.noPasscode') : t('security.caption', { method })}
      </Text>
      {problem && (
        <View style={styles.problem}>
          <Notice text={problem} />
          <LinkButton
            icon="settings"
            label={t('security.openSettings')}
            onPress={() => void Linking.openSettings()}
            testID="app-lock-open-settings"
          />
        </View>
      )}
      {lock.enabled && (
        <>
          <SectionLabel>{t('security.requireAfter')}</SectionLabel>
          <Surface padded={false}>
            {REQUIRE_AFTER_SECONDS.map((seconds, index) => {
              const selected = lock.requireAfter === seconds;
              return (
                <Fragment key={seconds}>
                  {index > 0 && <ListDivider inset={spacing.gutter} />}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => void services.setRequireAfter(seconds)}
                    style={({ pressed }) => [
                      styles.option,
                      pressed && { backgroundColor: colors.fieldBg },
                    ]}
                    testID={`app-lock-after-${seconds}`}
                  >
                    <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
                      {t(`security.after_${seconds}`)}
                    </Text>
                    {selected && <Icon name="check" size={18} color={colors.accent} />}
                  </Pressable>
                </Fragment>
              );
            })}
          </Surface>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  problem: {
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH_TARGET + 6,
    paddingHorizontal: spacing.gutter,
  },
  flex: {
    flex: 1,
  },
});
