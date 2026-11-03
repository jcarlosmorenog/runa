import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Surface, spacing, typography, useTheme } from '@/ui';

/** An Insights card: a small caps title, something on the right, the content. */
export function InsightsCard({
  title,
  right,
  children,
  testID,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Surface>
      <View style={styles.content} testID={testID}>
        <View style={styles.header}>
          <Text
            accessibilityRole="header"
            style={[typography.label, styles.flex, { color: colors.textSecondary }]}
          >
            {title}
          </Text>
          {right}
        </View>
        {children}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
});
