import { StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type BadgeProps = {
  label: string;
  /** Leading icon (Scheduled → `clock`), or an amber dot (Not synced). */
  icon?: IconName;
  dot?: boolean;
  /**
   * `expense`: red on a red tint (the + 30.00 fee badge, Flow 3 D, Overdue). `warning`: amber
   * (Due in 5d). `success`: green (Paid).
   */
  tone?: 'neutral' | 'expense' | 'warning' | 'success';
};

/** Small secondary tag after a row's route: Scheduled · MSI 3/12 · Not synced. */
export function Badge({ label, icon, dot = false, tone = 'neutral' }: BadgeProps) {
  const { colors } = useTheme();
  const look = {
    neutral: { text: colors.textSecondary, background: colors.fieldBg },
    expense: { text: colors.expense, background: colors.expenseSoft },
    warning: { text: colors.warningText, background: colors.warningSoft },
    success: { text: colors.accent, background: colors.accentSoft },
  }[tone];
  const text = look.text;
  return (
    <View style={[styles.badge, { backgroundColor: look.background }]}>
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
