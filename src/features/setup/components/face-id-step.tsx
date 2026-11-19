import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useDeviceAuthKind, useServices } from '@/di';
import type { DeviceAuthKind } from '@/domain/ports';
import { authPrompt } from '@/shared/auth-prompt';
import { useT } from '@/shared/i18n';
import {
  Button,
  Icon,
  type IconName,
  LinkButton,
  Notice,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useSetup } from '../hooks/use-setup';
import { StepLayout } from './step-layout';

type Variant = 'face_id' | 'touch_id' | 'passcode';
const ICON: Record<Variant, IconName> = {
  face_id: 'scan-face',
  touch_id: 'fingerprint-pattern',
  passcode: 'rectangle-ellipsis',
};
const BUTTON_ICON: Record<Variant, IconName> = {
  face_id: 'scan-face',
  touch_id: 'fingerprint-pattern',
  passcode: 'grid-3x3',
};
const variantOf = (kind: DeviceAuthKind | null): Variant =>
  kind === 'face_id' || kind === 'touch_id' ? kind : 'passcode';

/** Flow 1 step "Face ID": Enable asks Face ID once (App lock on, Require after 1 min); Not now goes on. */
export function FaceIdStep() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const kind = useDeviceAuthKind();
  const { update } = useSetup();
  const [problem, setProblem] = useState<string | null>(null);
  const variant = variantOf(kind);
  const next = () => update({ step: 'currency' });

  async function enable() {
    const result = await services.enableAppLock(authPrompt(t, t('security.enablePrompt')));
    if (result === 'success') next();
    else if (result === 'unavailable') {
      setProblem(
        kind === 'none'
          ? t('security.noPasscode')
          : t('security.iosOff', { method: t(`security.method_${variant}`) }),
      );
    }
  }

  return (
    <StepLayout
      testID="setup-face-id"
      footer={
        <>
          {problem && <Notice text={problem} />}
          <Button
            label={t(`setup.faceId.enable_${variant}`)}
            icon={BUTTON_ICON[variant]}
            onPress={() => void enable()}
            testID="setup-face-id-enable"
          />
          <View style={styles.center}>
            <LinkButton
              label={t('setup.faceId.notNow')}
              onPress={next}
              testID="setup-face-id-skip"
            />
          </View>
          {services.loadSampleData && (
            <View style={styles.center}>
              <LinkButton
                icon="flask-conical"
                label={t('setup.currency.sampleData')}
                onPress={() => void services.loadSampleData?.()}
                testID="setup-sample-data"
              />
            </View>
          )}
        </>
      }
    >
      <View style={styles.intro}>
        <View style={[styles.glyph, { backgroundColor: colors.accentSoft }]}>
          <Icon name={ICON[variant]} size={44} color={colors.accent} />
        </View>
        <Text
          accessibilityRole="header"
          style={[typography.largeTitle, { color: colors.textPrimary }]}
        >
          {t(`setup.faceId.title_${variant}`)}
        </Text>
        <Text style={[typography.lead, { color: colors.textSecondary }]}>
          {t(variant === 'passcode' ? 'setup.faceId.subtitlePasscode' : 'setup.faceId.subtitle')}
        </Text>
      </View>
      <View style={[styles.note, { backgroundColor: colors.fieldBg }]}>
        <Icon name="settings" size={16} color={colors.textSecondary} />
        <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
          {t('setup.faceId.note')}
        </Text>
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: spacing.md,
    paddingTop: spacing.xl * 2,
  },
  glyph: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    width: 96,
    height: 96,
    borderRadius: 48,
    marginBottom: spacing.xl,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.field,
  },
  // LinkButton aligns itself to the start; a row centers it.
  center: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
});
