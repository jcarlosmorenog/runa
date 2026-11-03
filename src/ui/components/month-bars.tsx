import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tint, typography, useTheme } from '../tokens';

type MonthBar = {
  /** Under the bar (Oct). */
  label: string;
  value: number;
  /** Spoken for the bar: "October 2026, 370 pesos". */
  accessibilityLabel: string;
};

type MonthBarsProps = {
  /** Oldest first. */
  bars: readonly MonthBar[];
  selected: number;
  onSelect: (index: number) => void;
  /** One hue for the one series (the category's color). */
  color: string;
  /** The selected bar's value, drawn above it (text tokens, never the series color). */
  selectedLabel: string;
  height?: number;
  testID?: string;
};

/**
 * Flow 8 C · 6-month bars: thin bars on a shared baseline, 4 px rounded tops; the selected month
 * in full color with its value above, the others tinted. Each bar is a button.
 */
export function MonthBars({
  bars,
  selected,
  onSelect,
  color,
  selectedLabel,
  height = 96,
  testID,
}: MonthBarsProps) {
  const { colors } = useTheme();
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <View style={styles.chart} testID={testID}>
      {bars.map((bar, index) => {
        const isSelected = index === selected;
        const barHeight = bar.value > 0 ? Math.max(4, (bar.value / max) * height) : 2;
        return (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={bar.accessibilityLabel}
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(index)}
            style={styles.column}
            testID={testID && `${testID}-${index}`}
          >
            <Text
              numberOfLines={1}
              style={[
                typography.code,
                styles.value,
                { color: colors.textPrimary, opacity: isSelected ? 1 : 0 },
              ]}
            >
              {selectedLabel}
            </Text>
            <View style={[styles.plot, { height }]}>
              <View
                style={[
                  styles.bar,
                  {
                    height: barHeight,
                    backgroundColor:
                      bar.value > 0 ? (isSelected ? color : tint(color)) : colors.border,
                  },
                ]}
              />
            </View>
            <Text
              style={[
                typography.code,
                { color: isSelected ? colors.textPrimary : colors.textSecondary },
              ]}
            >
              {bar.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    flexDirection: 'row',
    gap: 2,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
  },
  value: {
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  plot: {
    alignSelf: 'stretch',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '56%',
    maxWidth: 28,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
});
