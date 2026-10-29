import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing, typography, useTheme } from '@/ui';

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
        <View style={[styles.mark, { backgroundColor: colors.accent }]}>
          <Text testID="home-mark" style={[styles.glyph, { color: colors.onColor }]}>
            ᚠ
          </Text>
        </View>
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
  mark: {
    width: 26,
    height: 26,
    borderRadius: radius.tileTiny,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    fontSize: 15,
  },
});
