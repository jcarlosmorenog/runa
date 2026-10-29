import { StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { spacing, typography, useTheme } from '../tokens';

type EmptyStateProps = {
  icon: IconName;
  title: string;
  message?: string;
  testID?: string;
};

/** Icon in a soft circle + a short line (Empty day, First use). */
export function EmptyState({ icon, title, message, testID }: EmptyStateProps) {
  const { colors } = useTheme();
  return (
    <View accessible testID={testID} style={styles.wrap}>
      <View style={[styles.circle, { backgroundColor: colors.fieldBg }]}>
        <Icon name={icon} size={28} color={colors.textTertiary} />
      </View>
      <Text style={[styles.title, { color: colors.textSecondary }]}>{title}</Text>
      {message && (
        <Text style={[typography.subhead, styles.message, { color: colors.textTertiary }]}>
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xxl,
    paddingBottom: 22,
    paddingHorizontal: 24,
  },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  message: {
    fontSize: 12.5,
    textAlign: 'center',
  },
});
