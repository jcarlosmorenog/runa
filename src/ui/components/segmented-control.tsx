import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, spacing, useTheme } from '../tokens';

type SegmentedControlProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
};

/** Expense · Income tabs at the top of quick add (Runa_v1.pen "Type Tabs"). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      testID={testID}
      style={[styles.track, { backgroundColor: colors.fieldBg }]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            testID={testID && `${testID}-${option.value}`}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && { backgroundColor: colors.surface }]}
          >
            <Text
              style={[
                styles.label,
                {
                  color: selected ? colors.textPrimary : colors.textSecondary,
                  fontWeight: selected ? '700' : '500',
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: 3,
    padding: 3,
    borderRadius: radius.field - 2,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.tileSmall,
  },
  label: {
    fontSize: 13.5,
    textAlign: 'center',
  },
});
