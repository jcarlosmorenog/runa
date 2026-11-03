import { Pressable, StyleSheet, Text } from 'react-native';

import { useT } from '@/shared/i18n';
import { type SyncChipState, syncChipState, useSyncStatus } from '@/shared/sync-status';

import { radius, spacing, typography, useTheme } from '../tokens';
import { type IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';

const ICONS: Record<SyncChipState, IconName> = {
  synced: 'cloud-check',
  syncing: 'refresh-cw',
  waiting: 'cloud-upload',
  offline: 'cloud-off',
  error: 'cloud-alert',
};

/**
 * Flow 2 · sync chip in the tab headers: quiet when synced or syncing, amber offline with what is
 * waiting, red on an error (Flow 9 · three levels of loudness). Tap → the Sync status sheet.
 */
export function SyncChip() {
  const { colors } = useTheme();
  const { t } = useT();
  const status = useSyncStatus();
  if (!status.enabled) return null;
  const state = syncChipState(status);
  const tone = {
    synced: { bg: colors.fieldBg, fg: colors.textSecondary },
    syncing: { bg: colors.fieldBg, fg: colors.textSecondary },
    waiting: { bg: colors.fieldBg, fg: colors.textSecondary },
    offline: { bg: colors.warningSoft, fg: colors.warningText },
    error: { bg: colors.expenseSoft, fg: colors.expense },
  }[state];
  const label = t(`sync.chip_${state}`, { count: status.waiting });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => status.actions.openStatus?.()}
      hitSlop={8}
      style={[styles.chip, { backgroundColor: tone.bg }]}
      testID="sync-chip"
    >
      <Icon name={ICONS[state]} size={14} color={tone.fg} />
      <Text style={[typography.badge, { color: tone.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
});
