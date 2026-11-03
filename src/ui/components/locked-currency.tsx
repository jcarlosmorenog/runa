import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '../primitives/icon';
import { radius, spacing, typography, useTheme } from '../tokens';

type LockedCurrencyProps = {
  currency: string;
  /** Why it can't change, read by VoiceOver after the code. */
  reason: string;
};

/** Flow 5 H: an account's currency once it has entries (shown, not editable). */
export function LockedCurrency({ currency, reason }: LockedCurrencyProps) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${currency}. ${reason}`}
      style={[styles.locked, { backgroundColor: colors.fieldBg }]}
    >
      <Text style={[typography.field, styles.flex, { color: colors.textSecondary }]}>
        {currency}
      </Text>
      <Icon name="lock" size={14} color={colors.textTertiary} />
    </View>
  );
}

const styles = StyleSheet.create({
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  flex: {
    flex: 1,
  },
});
