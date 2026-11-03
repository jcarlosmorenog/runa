import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { localDate } from '@/domain/time';
import { formatDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { SectionLabel, TextField, radius, spacing, typography, useTheme } from '@/ui';

import { initials } from '../components/profile-card';

/** Flow 9 B · Profile: initials, Name (editable), Email (read-only), Member since. No password. */
export function ProfileScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const user = useObservable(services.auth?.user() ?? NONE);
  const name = useObservable(services.settings.setting('profileName')) ?? '';
  if (!user) return null;
  const since = localDate(new Date(user.createdAt).toISOString().slice(0, 10));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="profile"
    >
      <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
        <Text style={[typography.title, { color: colors.onColor }]}>
          {initials(name, user.email)}
        </Text>
      </View>
      <View>
        <SectionLabel>{t('sync.name')}</SectionLabel>
        <TextField
          value={name}
          onChangeText={(text) =>
            void services.saveProfileName(text.trim().length > 0 ? text : null)
          }
          placeholder={t('sync.namePlaceholder')}
          textContentType="name"
          autoCapitalize="words"
          maxLength={60}
          background="surface"
          testID="profile-name"
        />
      </View>
      <View>
        <SectionLabel>{t('sync.email')}</SectionLabel>
        <TextField
          value={user.email}
          onChangeText={() => {}}
          placeholder={t('sync.email')}
          editable={false}
          background="surface"
          testID="profile-email"
        />
        <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
          {t('sync.emailCaption')}
        </Text>
      </View>
      <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
        {t('sync.memberSince', { date: formatDay(since, language) })}
      </Text>
    </ScrollView>
  );
}

const NONE = { get: async () => null, observe: () => () => {} };

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  avatar: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    width: 72,
    height: 72,
    borderRadius: radius.pill,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
});
