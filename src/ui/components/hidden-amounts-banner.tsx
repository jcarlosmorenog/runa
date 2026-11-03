import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';

import { Icon } from '../primitives/icon';
import { spacing, typography, useTheme } from '../tokens';

/**
 * Flow 9 E: while Hide amounts is on, a quiet line on the Ledger, Accounts and Insights: hidden →
 * Show (Face ID); shown → Hide (until Runa goes to the background anyway).
 */
export function HiddenAmountsBanner() {
  const { colors } = useTheme();
  const { t } = useT();
  const hidden = useHideAmounts((s) => s.hidden);
  const revealed = useHideAmounts((s) => s.revealed);
  if (!hidden) return null;

  const action = revealed
    ? () => useHideAmounts.getState().setRevealed(false)
    : () => useHideAmounts.getState().actions.reveal?.();
  return (
    <View style={styles.banner} testID="hidden-amounts-banner">
      <Icon name={revealed ? 'eye' : 'eye-off'} size={15} color={colors.textSecondary} />
      <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
        {t(revealed ? 'security.bannerShown' : 'security.bannerHidden')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={action}
        hitSlop={8}
        testID="hidden-amounts-action"
      >
        <Text style={[typography.field, { color: colors.accent }]}>
          {t(revealed ? 'security.bannerHide' : 'security.bannerShow')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  flex: {
    flex: 1,
  },
});
