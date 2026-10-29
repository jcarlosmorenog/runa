import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type PickerFieldProps = {
  /** Uppercase caption above the box (PAID FROM). */
  label: string;
  /** The chosen value, or undefined to show the placeholder. */
  value?: string;
  placeholder: string;
  /** Tile for the chosen account or category. */
  leading?: ReactNode;
  onPress: () => void;
  testID?: string;
};

/** A labeled box that opens a picker sheet (Paid from, Category). */
export function PickerField({
  label,
  value,
  placeholder,
  leading,
  onPress,
  testID,
}: PickerFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <Text
        style={[typography.label, { color: colors.textSecondary }]}
        importantForAccessibility="no"
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ?? placeholder}`}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [
          styles.box,
          { backgroundColor: colors.fieldBg },
          pressed && styles.pressed,
        ]}
      >
        {value !== undefined && leading}
        <Text
          numberOfLines={1}
          style={[
            typography.field,
            styles.value,
            value === undefined && { fontWeight: '500' },
            { color: value === undefined ? colors.textTertiary : colors.textPrimary },
          ]}
        >
          {value ?? placeholder}
        </Text>
        <Icon name="chevron-down" size={18} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minWidth: 140,
    gap: 5,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    borderRadius: radius.field,
  },
  value: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
