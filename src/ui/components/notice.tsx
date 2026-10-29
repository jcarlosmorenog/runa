import { StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

/** A one-line note under a field: neutral info, or an amber warning that doesn't block. */
export function Notice({
  text,
  tone = 'info',
  testID,
}: {
  text: string;
  tone?: 'info' | 'warning';
  testID?: string;
}) {
  const { colors } = useTheme();
  const warning = tone === 'warning';
  const icon: IconName = warning ? 'triangle-alert' : 'info';
  return (
    <View
      accessible
      testID={testID}
      style={[
        styles.notice,
        warning && { backgroundColor: colors.warningSoft },
        warning && styles.padded,
      ]}
    >
      <Icon name={icon} size={14} color={warning ? colors.warningText : colors.textTertiary} />
      <Text
        style={[
          typography.subhead,
          styles.text,
          { color: warning ? colors.warningText : colors.textSecondary },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.field,
  },
  padded: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  text: {
    flex: 1,
    fontWeight: '600',
  },
});
