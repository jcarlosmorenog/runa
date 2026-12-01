import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { BrandMark, Button, Notice, TextField, radius, spacing, typography, useTheme } from '@/ui';

import { StepLayout } from '../components/step-layout';
import { useCountdown } from '../hooks/use-countdown';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE_LIMIT_S = 60;

type SignInProps = {
  /** Flow 9 L: signing in again; the email is the one used on this iPhone, read-only. */
  locked?: boolean;
  onSent: (email: string) => void;
  /** Flow 9 L when this iPhone saved no email: the way out is Sign out (clears it). */
  onSignOut?: () => void;
};

/**
 * Flow 1 · 1 Welcome / email: invite-only, no password. Send code always moves on (the screen
 * never says whether an email is invited); offline and rate limits say so.
 */
export function SignInScreen({ locked = false, onSent, onSignOut }: SignInProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const insets = useSafeAreaInsets();
  const online = useObservable(services.connectivity.online()) ?? true;
  const lockedEmail = useObservable(services.settings.setting('signedInEmail'));
  const [typed, setTyped] = useState('');
  const [sending, setSending] = useState(false);
  const [showInvalid, setShowInvalid] = useState(false);
  const wait = useCountdown();
  const email = locked ? (lockedEmail ?? '') : typed;
  // Locked, but this iPhone saved no email (setup finished without a session, e.g. on a build
  // without a backend): there is nothing to sign in again with, and Settings has no Sign out for
  // it. Typing another email isn't offered: it would push this iPhone's data into that account.
  // The way out is Sign out, whose sheet counts what never synced and will be lost.
  const noSavedEmail = locked && lockedEmail !== undefined && !lockedEmail && !!onSignOut;
  const valid = EMAIL.test(email.trim());

  async function send() {
    if (!valid) {
      setShowInvalid(true);
      return;
    }
    setSending(true);
    const result = await services.sendSignInCode(email);
    setSending(false);
    if (result === 'sent') onSent(email.trim().toLowerCase());
    else if (result === 'rate_limited') wait.start(RATE_LIMIT_S);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, backgroundColor: colors.screenBg }]}>
      <StepLayout
        testID="sign-in"
        footer={
          <>
            {!online && !noSavedEmail && <Notice tone="warning" text={t('signIn.offline')} />}
            {wait.left > 0 && (
              <Notice tone="warning" text={t('signIn.rateLimited', { time: wait.text })} />
            )}
            {noSavedEmail ? (
              <Button
                label={t('sync.signOut')}
                icon="log-out"
                variant="danger"
                onPress={onSignOut}
                testID="sign-in-sign-out"
              />
            ) : (
              <Button
                label={sending ? t('signIn.sending') : t('signIn.sendCode')}
                icon="mail"
                disabled={!valid || sending || !online || wait.left > 0}
                onPress={() => void send()}
                testID="sign-in-send"
              />
            )}
            {!noSavedEmail && (
              <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
                {t('signIn.footer')}
              </Text>
            )}
          </>
        }
      >
        <View style={styles.intro}>
          <BrandMark size={56} />
          {!noSavedEmail && (
            <View style={[styles.pill, { backgroundColor: colors.accentSoft }]}>
              <Text style={[typography.badge, { color: colors.accent }]}>{t('signIn.invite')}</Text>
            </View>
          )}
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, { color: colors.textPrimary }]}
          >
            {t('signIn.title')}
          </Text>
          <Text
            style={[typography.lead, { color: colors.textSecondary }]}
            testID={noSavedEmail ? 'sign-in-no-saved-email' : undefined}
          >
            {noSavedEmail ? t('signIn.noSavedEmail') : t('signIn.subtitle')}
          </Text>
        </View>
        {!noSavedEmail && (
          <View style={styles.field}>
            <TextField
              value={email}
              onChangeText={(text) => {
                setTyped(text);
                setShowInvalid(false);
              }}
              placeholder={t('signIn.emailPlaceholder')}
              icon="mail"
              keyboardType="email-address"
              textContentType="emailAddress"
              autoCapitalize="none"
              editable={!locked && !sending}
              autoFocus={!locked}
              onSubmitEditing={() => void send()}
              background="surface"
              testID="sign-in-email"
            />
            {showInvalid && !valid && (
              <Text
                style={[typography.subhead, { color: colors.expense }]}
                testID="sign-in-invalid"
              >
                {t('signIn.invalidEmail')}
              </Text>
            )}
            {locked && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('signIn.lockedEmail')}
              </Text>
            )}
          </View>
        )}
      </StepLayout>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  intro: {
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  field: {
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
});
