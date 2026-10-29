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
  /** Second line under the value (`Cash & Bank · MXN`), for the taller From / To boxes. */
  subtitle?: string;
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
  subtitle,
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
        accessibilityLabel={[label, value ?? placeholder, value && subtitle]
          .filter(Boolean)
          .join(', ')}
        onPress={onPress}
        testID={testID}
        style={({ pressed }) => [
          styles.box,
          subtitle !== undefined && styles.tall,
          { backgroundColor: colors.fieldBg },
          pressed && styles.pressed,
        ]}
      >
        {value !== undefined && leading}
        <View style={styles.value}>
          <Text
            numberOfLines={1}
            // Account names in the half-width From / To boxes shrink a little before truncating.
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[
              typography.field,
              value === undefined && { fontWeight: '500' },
              { color: value === undefined ? colors.textTertiary : colors.textPrimary },
            ]}
          >
            {value ?? placeholder}
          </Text>
          {value !== undefined && subtitle && (
            <Text numberOfLines={1} style={[styles.subtitle, { color: colors.textSecondary }]}>
              {subtitle}
            </Text>
          )}
        </View>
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
    gap: 1,
  },
  tall: {
    minHeight: 52,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.7,
  },
});
