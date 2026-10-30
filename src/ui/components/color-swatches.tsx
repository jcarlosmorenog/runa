import { Pressable, StyleSheet, View } from 'react-native';

import { CATEGORY_PICKER_COLORS, type CategoryColor, categoryColors } from '../tokens';

/** The 8 category colors (Flow 7 B); the chosen one gets a ring. */
export function ColorSwatches({
  value,
  onChange,
  labels,
}: {
  value: string;
  onChange: (color: CategoryColor) => void;
  /** Spoken color names, by key. */
  labels: Readonly<Record<CategoryColor, string>>;
}) {
  return (
    <View accessibilityRole="radiogroup" style={styles.row}>
      {CATEGORY_PICKER_COLORS.map((key) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={labels[key]}
            accessibilityState={{ selected }}
            hitSlop={4}
            onPress={() => onChange(key)}
            testID={`color-${key}`}
            style={[styles.ring, selected && { borderColor: categoryColors[key] }]}
          >
            <View style={[styles.dot, { backgroundColor: categoryColors[key] }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  ring: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
});
