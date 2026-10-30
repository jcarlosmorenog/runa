import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '../tokens';

/** Text button for a sheet header: Cancel (regular), Save (bold, gray while disabled). */
export function HeaderButton({
  label,
  onPress,
  bold = false,
  disabled = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  bold?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={10}
      testID={testID}
    >
      <Text
        style={[
          styles.label,
          {
            fontWeight: bold ? '700' : '500',
            color: disabled ? colors.textTertiary : colors.accent,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 16,
    paddingHorizontal: 4,
  },
});
