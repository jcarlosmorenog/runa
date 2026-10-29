import { Pressable, StyleSheet, Text } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  testID?: string;
};

/** Full-width primary action (Add expense). Disabled = gray, like the mock's empty form. */
export function Button({ label, onPress, icon, disabled = false, testID }: ButtonProps) {
  const { colors } = useTheme();
  const foreground = disabled ? colors.textTertiary : colors.onColor;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: disabled ? colors.fieldBg : colors.accent },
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
