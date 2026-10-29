import { StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type BadgeProps = {
  label: string;
  /** Leading icon (Scheduled → `clock`), or an amber dot (Not synced). */
  icon?: IconName;
  dot?: boolean;
  /** `expense`: red text on a red tint (the + 30.00 fee badge, Flow 3 D). */
  tone?: 'neutral' | 'expense';
};

/** Small secondary tag after a row's route: Scheduled · MSI 3/12 · Not synced. */
export function Badge({ label, icon, dot = false, tone = 'neutral' }: BadgeProps) {
  const { colors } = useTheme();
  const text = tone === 'expense' ? colors.expense : colors.textSecondary;
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: tone === 'expense' ? colors.expenseSoft : colors.fieldBg },
      ]}
    >
      {icon && <Icon name={icon} size={11} color={text} />}
      {dot && <View style={[styles.dot, { backgroundColor: colors.warning }]} />}
      <Text style={[typography.badge, { color: text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 18,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.badge,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
