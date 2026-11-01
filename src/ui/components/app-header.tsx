import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, typography, useTheme } from '../tokens';
import { BrandMark } from './brand-mark';

/** ᚠ mark + Runa wordmark on the tab screens (Ledger, Accounts). The sync chip joins with sync (M3). */
export function AppHeader() {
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
