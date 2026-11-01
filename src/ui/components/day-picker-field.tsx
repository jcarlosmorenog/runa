import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import {
  accessibilityIdentifier,
  accessibilityLabel,
  pickerStyle,
  tag,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, typography, useTheme } from '../tokens';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

type DayPickerFieldProps = {
  value: number | null;
  onChange: (day: number) => void;
  /** Field label and VoiceOver name (Cut day, Due day). */
  label: string;
  /** Shown before a day is chosen. */
  placeholder: string;
  testID?: string;
};

/** A day of the month, 1–31, as the native iOS menu picker inside a field box. */
export function DayPickerField({
  value,
  onChange,
  label,
  placeholder,
  testID,
}: DayPickerFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
      <View style={[styles.box, { backgroundColor: colors.fieldBg }]}>
        {value === null && (
          <Text style={[typography.field, styles.placeholder, { color: colors.textTertiary }]}>
            {placeholder}
          </Text>
        )}
        <Host matchContents alignment="trailing" style={styles.host}>
          <Picker
            selection={value ?? 0}
            onSelectionChange={(day: number) => onChange(day)}
            modifiers={[
              pickerStyle('menu'),
              tint(colors.textPrimary),
              accessibilityLabel(label),
              ...(testID ? [accessibilityIdentifier(testID)] : []),
            ]}
          >
            {value === null && <SwiftText modifiers={[tag(0)]}>—</SwiftText>}
            {DAYS.map((day) => (
              <SwiftText key={day} modifiers={[tag(day)]}>
                {String(day)}
              </SwiftText>
            ))}
          </Picker>
        </Host>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    gap: spacing.sm,
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 48,
    borderRadius: radius.field,
    paddingHorizontal: spacing.md,
  },
  placeholder: {
    flex: 1,
    paddingLeft: spacing.xs,
  },
  host: {
    flexShrink: 0,
  },
});
