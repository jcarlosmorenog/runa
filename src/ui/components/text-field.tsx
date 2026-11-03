import { StyleSheet, TextInput, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type TextFieldProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  icon?: IconName;
  maxLength?: number;
  /** Grows with the text (the Edit sheet's description). */
  multiline?: boolean;
  /** `surface`: white box on the gray screen (Edit sheet); default sits on a card. */
  background?: 'field' | 'surface';
  /** `number-pad` for digits only (a card's last 4); `decimal-pad` for a rate. */
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'email-address';
  /** iOS autofill: Keychain / Contacts email (Flow 1 · Welcome). */
  textContentType?: 'emailAddress' | 'name';
  /** Read-only (Flow 9 L: the email signing in again is locked). */
  editable?: boolean;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
  /** `characters` for tickers (NVDA): the keyboard capitalizes, the text isn't rewritten. */
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  testID?: string;
};

/** One-line text input on the field background (Description, picker search). */
export function TextField({
  value,
  onChangeText,
  placeholder,
  icon,
  maxLength,
  multiline = false,
  background = 'field',
  keyboardType = 'default',
  autoCapitalize,
  textContentType,
  editable = true,
  autoFocus,
  onSubmitEditing,
  testID,
}: TextFieldProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.field,
        { backgroundColor: background === 'surface' ? colors.surface : colors.fieldBg },
      ]}
    >
      {icon && <Icon name={icon} size={17} color={colors.textTertiary} />}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        accessibilityLabel={placeholder}
        maxLength={maxLength}
        multiline={multiline}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={keyboardType === 'email-address' ? false : undefined}
        textContentType={textContentType}
        editable={editable}
        autoFocus={autoFocus}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={multiline ? 'default' : 'done'}
        testID={testID}
        style={[
          typography.field,
          styles.input,
          { color: editable ? colors.textPrimary : colors.textSecondary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 42,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  input: {
    flex: 1,
    fontWeight: '500',
    paddingVertical: spacing.md,
  },
});
