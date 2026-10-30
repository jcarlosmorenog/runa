import { DatePicker, Host } from '@expo/ui/swift-ui';
import {
  accessibilityIdentifier,
  accessibilityLabel,
  datePickerStyle,
  labelsHidden,
  tint,
} from '@expo/ui/swift-ui/modifiers';

import { useTheme } from '../tokens';

type DateTimeFieldProps = {
  /** `date`: the day; `time`: hour and minute. */
  mode: 'date' | 'time';
  value: Date;
  onChange: (value: Date) => void;
  label: string;
  testID?: string;
};

/** iOS compact date or time picker (native pill that opens the calendar / wheel). */
export function DateTimeField({ mode, value, onChange, label, testID }: DateTimeFieldProps) {
  const { colors } = useTheme();
  return (
    <Host matchContents alignment="trailing">
      <DatePicker
        selection={value}
        displayedComponents={[mode === 'date' ? 'date' : 'hourAndMinute']}
        onDateChange={onChange}
        modifiers={[
          labelsHidden(),
          datePickerStyle('compact'),
          tint(colors.accent),
          accessibilityLabel(label),
          ...(testID ? [accessibilityIdentifier(testID)] : []),
        ]}
      />
    </Host>
  );
}
