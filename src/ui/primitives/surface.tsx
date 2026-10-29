import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { radius, spacing, useTheme } from '../tokens';

type SurfaceProps = {
  children: ReactNode;
  /** Cards pad their content; grouped lists (rows reach the edges) don't. */
  padded?: boolean;
  style?: ViewStyle;
  testID?: string;
};

/** The rounded white (dark: elevated gray) card every Ledger section sits on. */
export function Surface({ children, padded = true, style, testID }: SurfaceProps) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.surface,
        padded ? styles.padded : styles.list,
        { backgroundColor: colors.surface },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  padded: {
    padding: spacing.xxl,
    gap: spacing.lg,
  },
  list: {
    paddingBottom: spacing.sm,
  },
});
