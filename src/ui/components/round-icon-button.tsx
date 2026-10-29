import { Pressable, StyleSheet } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { MIN_TOUCH_TARGET, useTheme } from '../tokens';

type RoundIconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Accent icon on a bordered circle (swap), instead of a plain surface circle (‹ ›). */
  accent?: boolean;
  size?: number;
  testID?: string;
};

/** Circular icon button: the date navigator's ‹ ›, the transfer swap. */
export function RoundIconButton({
  icon,
  label,
  onPress,
  accent = false,
  size = 36,
  testID,
}: RoundIconButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={Math.max(0, (MIN_TOUCH_TARGET - size) / 2)}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface },
        accent && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={icon}
        size={accent ? 20 : 22}
        color={accent ? colors.accent : colors.textPrimary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
