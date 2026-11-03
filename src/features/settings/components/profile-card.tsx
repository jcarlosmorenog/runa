import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { useObservable } from '@/shared/use-observable';
import { Icon, Surface, radius, spacing, typography, useTheme } from '@/ui';

/** Two letters from the name, else from the email ("jc@…" → "JC"). */
export function initials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 0)
    return words
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('');
  return email.slice(0, 2).toUpperCase();
}

/** Flow 9 A · Profile card: initials avatar, name, email → Profile. Signed in only. */
export function ProfileCard() {
  const { colors } = useTheme();
  const services = useServices();
  const user = useObservable(services.auth?.user() ?? NONE);
  const name = useObservable(services.settings.setting('profileName')) ?? '';
  if (!user) return null;
  return (
    <Surface padded={false}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/settings/profile')}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        testID="settings-profile"
      >
        <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
          <Text style={[typography.headline, { color: colors.onColor }]}>
            {initials(name, user.email)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[typography.headline, { color: colors.textPrimary }]}>
            {name || user.email.split('@')[0]}
          </Text>
          <Text numberOfLines={1} style={[typography.subhead, { color: colors.textSecondary }]}>
            {user.email}
          </Text>
        </View>
        <Icon name="chevron-right" size={16} color={colors.textTertiary} />
      </Pressable>
    </Surface>
  );
}

const NONE = { get: async () => null, observe: () => () => {} };

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderRadius: radius.pill,
  },
  pressed: {
    opacity: 0.6,
  },
  flex: {
    flex: 1,
  },
});
