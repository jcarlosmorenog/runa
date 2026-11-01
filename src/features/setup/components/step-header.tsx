import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/shared/i18n';
import { RoundIconButton, radius, spacing, typography, useTheme } from '@/ui';

type StepHeaderProps = {
  /** 1-based. */
  current: number;
  total: number;
  onBack?: () => void;
};

/** ‹ back · "Step 2 of 3" · one bar per step, filled up to the current one (Flow 1 setup). */
export function StepHeader({ current, total, onBack }: StepHeaderProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const label = t('setup.step', { current, total });
  return (
    <View style={styles.header}>
      <View style={styles.row}>
        {onBack ? (
          <RoundIconButton
            icon="chevron-left"
            label={t('setup.back')}
            onPress={onBack}
            testID="setup-back"
          />
        ) : (
          <View />
        )}
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{label}</Text>
      </View>
      <View
        style={styles.bars}
        accessible
        accessibilityLabel={label}
        accessibilityRole="progressbar"
      >
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[styles.bar, { backgroundColor: i < current ? colors.accent : colors.border }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  bars: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
  },
});
