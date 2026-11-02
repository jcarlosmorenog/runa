import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type StepperProps = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** VoiceOver name, e.g. "Times". */
  label: string;
  testID?: string;
};

/** − N + for small counts (repeat every N, ends after N times). VoiceOver adjusts it up and down. */
export function Stepper({ value, min, max, onChange, label, testID }: StepperProps) {
  const { colors } = useTheme();
  const set = (next: number) => onChange(Math.max(min, Math.min(max, next)));
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min, max }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      style={[styles.stepper, { backgroundColor: colors.fieldBg }]}
      testID={testID}
    >
      <Pressable
        hitSlop={8}
        disabled={value <= min}
        onPress={() => set(value - 1)}
        testID={testID && `${testID}-minus`}
      >
        <Icon
          name="minus"
          size={16}
          color={value <= min ? colors.textTertiary : colors.textPrimary}
        />
      </Pressable>
      <Text style={[typography.field, styles.value, { color: colors.textPrimary }]}>{value}</Text>
      <Pressable
        hitSlop={8}
        disabled={value >= max}
        onPress={() => set(value + 1)}
        testID={testID && `${testID}-plus`}
      >
        <Icon
          name="plus"
          size={16}
          color={value >= max ? colors.textTertiary : colors.textPrimary}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 32,
    borderRadius: radius.pill,
  },
  value: {
    minWidth: 24,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
