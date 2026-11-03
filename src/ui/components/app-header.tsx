import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';

import { spacing, typography, useTheme } from '../tokens';
import { Icon } from '../primitives/icon';
import { BrandMark } from './brand-mark';
import { SyncChip } from './sync-chip';

/**
 * ᚠ mark + Runa wordmark on the tab screens (Ledger, Accounts). Long press = Hide amounts quick
 * toggle (Flow 9 design decision). The sync chip sits on the right once sync is on.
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
        <View>
          <BrandMark testID="home-mark" />
          {hidden && (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.textPrimary, borderColor: colors.surface },
              ]}
              testID="home-mark-hidden"
            >
              <Icon name="eye-off" size={9} color={colors.surface} />
            </View>
          )}
        </View>
        <Text style={[typography.title, { color: colors.textPrimary }]}>Runa</Text>
      </Pressable>
      <SyncChip />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Flow 9 E: the mark wears a small badge while amounts are hidden.
  badge: {
    position: 'absolute',
    top: -5,
    left: -5,
    alignItems: 'center',
    justifyContent: 'center',
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  brand: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
  },
});
