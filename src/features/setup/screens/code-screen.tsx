import { NotificationFeedbackType, notificationAsync } from 'expo-haptics';
import { type ComponentRef, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useServices } from '@/di';
import type { VerifyCodeResult } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  Button,
  Icon,
  LinkButton,
  Notice,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { StepLayout } from '../components/step-layout';
import { useCountdown } from '../hooks/use-countdown';

const LENGTH = 6;
const RESEND_S = 60;
const LOCKED_S = 300;

type CodeProps = {
  email: string;
  onVerified: () => void;
  /** Back to Welcome with the email prefilled; absent when the email is locked (Flow 9 L). */
  onChangeEmail?: () => void;
};

/**
 * Flow 1 · 2 Enter code: one field drawn as 6 boxes (iOS one-time-code autofill and paste fill
 * them all), verifies on the 6th digit; wrong → red, error haptic, cleared; expired → Resend;
 * too many attempts → locked with a countdown. Resend waits 60 s.
 */
export function CodeScreen({ email, onVerified, onChangeEmail }: CodeProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const insets = useSafeAreaInsets();
  const online = useObservable(services.connectivity.online()) ?? true;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<Exclude<VerifyCodeResult, 'ok' | 'offline'> | null>(null);
  const resend = useCountdown(RESEND_S);
  const lock = useCountdown();
  const locked = lock.left > 0;

  async function verify(value: string) {
    if (value.length !== LENGTH || verifying || !online || locked) return;
    setVerifying(true);
    const result = await services.verifySignIn(email, value);
    setVerifying(false);
    if (result === 'ok') {
      onVerified();
      return;
    }
    if (result === 'offline') return;
    setError(result);
    setCode('');
    input.current?.focus();
    void notificationAsync(NotificationFeedbackType.Error);
    if (result === 'locked') lock.start(LOCKED_S);
  }

  async function sendAgain() {
    const result = await services.sendSignInCode(email);
    if (result === 'sent') {
      resend.start(RESEND_S);
      setError(null);
      toast.show({ message: t('signIn.resent') });
    } else if (result === 'rate_limited') {
      lock.start(RESEND_S);
    }
  }

  const message =
    error === 'invalid'
      ? t('signIn.invalid')
      : error === 'expired'
        ? t('signIn.expired')
        : locked
          ? t('signIn.locked', { time: lock.text })
          : null;
  const red = error === 'invalid' || error === 'expired';

  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.screenBg }]}>
      <StepLayout
        title={t('signIn.codeTitle')}
        testID="sign-in-code"
        footer={
          <>
            {!online && <Notice tone="warning" text={t('signIn.offline')} />}
            <Button
              label={verifying ? t('signIn.verifying') : t('signIn.verify')}
              disabled={code.length !== LENGTH || verifying || !online || locked}
              onPress={() => void verify(code)}
              testID="sign-in-verify"
            />
            <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
              {t('signIn.expires')}
            </Text>
          </>
        }
      >
        <View style={styles.block}>
          <Text style={[typography.lead, { color: colors.textSecondary }]}>
            {t('signIn.codeSubtitle')}
          </Text>
          <View style={[styles.chip, { backgroundColor: colors.surface }]}>
            <Icon name="mail" size={14} color={colors.textSecondary} />
            <Text
              numberOfLines={1}
              style={[typography.body, styles.flex, { color: colors.textPrimary }]}
              testID="sign-in-code-email"
            >
              {email}
            </Text>
            {onChangeEmail && (
              <LinkButton
                label={t('signIn.change')}
                onPress={onChangeEmail}
                testID="sign-in-change"
              />
            )}
          </View>
        </View>

        <View style={styles.block}>
          <View style={styles.boxes}>
            {Array.from({ length: LENGTH }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.box,
                  {
                    backgroundColor: colors.surface,
                    borderColor: red
                      ? colors.expense
                      : i === code.length && !locked
                        ? colors.accent
                        : colors.border,
                  },
                ]}
              >
                <Text style={[typography.title, { color: colors.textPrimary }]}>
                  {code[i] ?? ''}
                </Text>
              </View>
            ))}
            <TextInput
              value={code}
              onChangeText={(text) => {
                const digits = text.replace(/\D/g, '').slice(0, LENGTH);
                setCode(digits);
                if (digits.length > 0) setError(null);
                if (digits.length === LENGTH) void verify(digits);
              }}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={LENGTH}
              autoFocus
              editable={!locked}
              accessibilityLabel={t('signIn.codeA11y', { count: code.length })}
              style={[StyleSheet.absoluteFill, styles.overlay]}
              testID="sign-in-code-input"
            />
          </View>
          {message && (
            <Text
              accessibilityLiveRegion="polite"
              style={[typography.subhead, { color: red ? colors.expense : colors.warningText }]}
              testID="sign-in-code-error"
            >
              {message}
            </Text>
          )}
          <View style={styles.center}>
            {resend.left > 0 && error !== 'expired' ? (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('signIn.resendIn', { time: resend.text })}
              </Text>
            ) : (
              <LinkButton
                label={t('signIn.resend')}
                onPress={() => void sendAgain()}
                testID="sign-in-resend"
              />
            )}
          </View>
        </View>
      </StepLayout>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  block: {
    gap: spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 44,
    borderRadius: radius.field,
  },
  boxes: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  box: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
    borderWidth: 1.5,
    borderRadius: radius.field,
  },
  // Over the boxes, nearly invisible: taps, VoiceOver, paste and autofill land on it.
  overlay: {
    opacity: 0.02,
    color: 'transparent',
  },
  center: {
    alignItems: 'center',
    textAlign: 'center',
  },
  flex: {
    flex: 1,
  },
});
