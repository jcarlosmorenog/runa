import { Pressable, StyleSheet, Text } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { spacing, useTheme } from '../tokens';

/** Accent text action, usually with an icon (+ Add fee); text only for Not now. */
export function LinkButton({
  icon,
  label,
  onPress,
  testID,
}: {
  icon?: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      hitSlop={8}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      {icon && <Icon name={icon} size={17} color={colors.accent} />}
      <Text style={[styles.label, { color: colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    minHeight: 28,
    paddingRight: spacing.md,
  },
  label: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
});
