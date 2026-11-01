import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, typography, useTheme } from '@/ui';

type StepLayoutProps = {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Pinned under the list: the step's main button and its caption. */
  footer: ReactNode;
  testID?: string;
};

/** A setup page: large title, subtitle, scrolling content, footer pinned above the home bar. */
export function StepLayout({ title, subtitle, children, footer, testID }: StepLayoutProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        testID={testID}
      >
        {title && (
          <View style={styles.intro}>
            <Text
              accessibilityRole="header"
              style={[typography.largeTitle, { color: colors.textPrimary }]}
            >
              {title}
            </Text>
            {subtitle && (
              <Text style={[typography.lead, { color: colors.textSecondary }]}>{subtitle}</Text>
            )}
          </View>
        )}
        {children}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { paddingBottom: insets.bottom + spacing.md, borderColor: colors.border },
        ]}
      >
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: spacing.xl * 2,
    paddingHorizontal: spacing.gutter + 4,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl * 2,
  },
  intro: {
    gap: spacing.md,
  },
  footer: {
    gap: spacing.md,
    alignItems: 'stretch',
    paddingHorizontal: spacing.gutter + 4,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
