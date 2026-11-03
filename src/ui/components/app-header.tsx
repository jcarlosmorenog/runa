import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';

import { spacing, typography, useTheme } from '../tokens';
import { BrandMark } from './brand-mark';

/**
 * ᚠ mark + Runa wordmark on the tab screens (Ledger, Accounts). Long press = Hide amounts quick
 * toggle (Flow 9 design decision). The sync chip joins with sync (M3).
 */
export function AppHeader() {
  const { colors } = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const hidden = useHideAmounts((s) => s.hidden);
  const toggle = () => useHideAmounts.getState().actions.quickToggle?.();
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top, backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Pressable
        style={styles.brand}
        accessible
        accessibilityRole="header"
        accessibilityLabel="Runa"
        accessibilityActions={[
          {
            name: 'longpress',
            label: t(hidden ? 'security.revealPrompt' : 'security.hideAmounts'),
          },
        ]}
        onAccessibilityAction={toggle}
        onLongPress={toggle}
        testID="app-header-brand"
      >
        <BrandMark testID="home-mark" />
        <Text style={[typography.title, { color: colors.textPrimary }]}>Runa</Text>
      </Pressable>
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
