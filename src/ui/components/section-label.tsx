import { StyleSheet, Text } from 'react-native';

import { spacing, typography, useTheme } from '../tokens';

/** Uppercase caption over a grouped list (RECENT, CASH & BANK). */
export function SectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[typography.label, styles.label, { color: colors.textSecondary }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    paddingTop: spacing.xxl,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.gutter,
  },
});
