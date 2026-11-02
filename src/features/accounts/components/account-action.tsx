import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName, spacing, typography, useTheme } from '@/ui';

type AccountActionProps = { icon: IconName; label: string; onPress: () => void; testID: string };

/** A round action under an account's balance (Flow 5 C, F): Expense · Buy · Revalue · ⋯. */
export function AccountAction({ icon, label, onPress, testID }: AccountActionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <View style={[styles.circle, { backgroundColor: colors.accentSoft }]}>
        <Icon name={icon} size={20} color={colors.accent} />
      </View>
      <Text style={[typography.subhead, styles.label, { color: colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 72,
  },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.6,
  },
});
