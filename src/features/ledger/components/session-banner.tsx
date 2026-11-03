import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import { Icon, MIN_TOUCH_TARGET, radius, spacing, typography, useTheme } from '@/ui';

/** Flow 9 L: the session ended; everything keeps working here until the owner signs in again. */
export function SessionBanner() {
  const { colors } = useTheme();
  const { t } = useT();
  const expired = useSyncStatus((s) => s.problem === 'unauthorized');
  if (!expired) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/reauth')}
      testID="session-banner"
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: colors.expenseSoft },
        pressed && styles.pressed,
      ]}
    >
      <Icon name="cloud-alert" size={18} color={colors.expense} />
      <Text style={[typography.subhead, styles.text, { color: colors.textPrimary }]}>
        {t('sync.sessionBanner')}
      </Text>
      <Icon name="chevron-right" size={16} color={colors.expense} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH_TARGET + 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.field,
  },
  text: {
    flex: 1,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
