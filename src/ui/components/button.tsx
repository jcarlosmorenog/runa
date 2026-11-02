import { Pressable, StyleSheet, Text } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  /** `danger`: red text on a red tint (Delete transaction). `secondary`: on a card (Skip once · Edit). */
  variant?: 'primary' | 'secondary' | 'danger';
  testID?: string;
};

/** Full-width primary action (Add expense). Disabled = gray, like the mock's empty form. */
export function Button({
  label,
  onPress,
  icon,
  disabled = false,
  variant = 'primary',
  testID,
}: ButtonProps) {
  const { colors } = useTheme();
  const look = {
    primary: { foreground: colors.onColor, background: colors.accent },
    secondary: { foreground: colors.textPrimary, background: colors.surface },
    danger: { foreground: colors.expense, background: colors.expenseSoft },
  }[variant];
  const foreground = disabled ? colors.textTertiary : look.foreground;
  const background = disabled ? colors.fieldBg : look.background;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background },
        pressed && styles.pressed,
      ]}
    >
      {icon && <Icon name={icon} size={19} color={foreground} />}
      <Text style={[typography.headline, styles.label, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.button,
  },
  label: {
    fontSize: 15,
    textAlign: 'center',
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
