import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark, spacing, typography, useTheme } from '@/ui';

/** ᚠ mark + Runa wordmark. The sync chip joins with sync (M3). */
export function LedgerHeader() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top, backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="Runa">
        <BrandMark testID="home-mark" />
        <Text style={[typography.title, { color: colors.textPrimary }]}>Runa</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
  },
});
