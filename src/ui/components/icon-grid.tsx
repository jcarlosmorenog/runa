import { Pressable, StyleSheet, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { categoryColors, isCategoryColor, radius, spacing, useTheme } from '../tokens';

type IconGridProps = {
  icons: readonly IconName[];
  value: string;
  /** The category's color: the chosen icon's cell is filled with it. */
  color: string;
  onChange: (icon: IconName) => void;
  /** Adds a ⋯ cell that opens the full icon sheet. */
  more?: { label: string; onPress: () => void };
};

/** A grid of icon cells; 8 per row on a phone (Flow 7 B). */
export function IconGrid({ icons, value, color, onChange, more }: IconGridProps) {
  const { colors } = useTheme();
  const fill = categoryColors[isCategoryColor(color) ? color : 'gray'];
  return (
    <View style={[styles.grid, { backgroundColor: colors.fieldBg }]}>
      {icons.map((icon) => {
        const selected = icon === value;
        return (
          <Pressable
            key={icon}
            accessibilityRole="button"
            accessibilityLabel={icon.replace(/-/g, ' ')}
            accessibilityState={{ selected }}
            onPress={() => onChange(icon)}
            testID={`icon-${icon}`}
            style={[styles.cell, { backgroundColor: selected ? fill : colors.surface }]}
          >
            <Icon name={icon} size={20} color={selected ? colors.onColor : colors.textSecondary} />
          </Pressable>
        );
      })}
      {more && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={more.label}
          onPress={more.onPress}
          testID="icon-more"
          style={[styles.cell, { backgroundColor: colors.surface }]}
        >
          <Icon name="ellipsis" size={20} color={colors.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.field + 2,
  },
  cell: {
    width: 38,
    height: 38,
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
