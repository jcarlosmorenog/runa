import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Money } from '@/domain/money';
import type { AmountSign } from '@/shared/format';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { Surface } from '../primitives/surface';
import { radius, spacing, typography, useTheme } from '../tokens';
import { AmountText } from './amount-text';

type SummaryTile = { label: string; value: Money; icon?: IconName; iconColor?: string };

type SummaryCardProps = {
  /** NET BALANCE, NET WORTH. */
  label: string;
  /** Gray text after the label (the day range). */
  caption?: string;
  linkLabel: string;
  value: Money;
  /** A foreign amount had no rate: ≈ before the number. */
  approximate: boolean;
  /** Net balance shows +/−; Net worth only −. Applies to the tiles too. */
  sign?: AmountSign;
  tiles: readonly [SummaryTile, SummaryTile];
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  testID?: string;
};

/** A headline amount with two tiles under it; tap opens Insights (Ledger Net balance, Accounts Net worth). */
export function SummaryCard({
  label,
  caption,
  linkLabel,
  value,
  approximate,
  sign = 'exceptZero',
  tiles,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: SummaryCardProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      testID={testID}
    >
      <Surface>
        <View style={styles.top}>
          <View style={styles.label}>
            <Text style={[typography.label, styles.caption, { color: colors.textSecondary }]}>
              {label}
            </Text>
            {caption && (
              <Text style={[styles.range, { color: colors.textTertiary }]}>{caption}</Text>
            )}
          </View>
          <View style={styles.link}>
            <Text style={[styles.linkLabel, { color: colors.accent }]}>{linkLabel}</Text>
            <Icon name="chevron-right" size={16} color={colors.accent} />
          </View>
        </View>
        <View style={styles.value}>
          {approximate && (
            <Text style={[typography.amountHero, { color: colors.textSecondary }]}>≈</Text>
          )}
          <AmountText
            value={value}
            size="hero"
            colored={false}
            sign={sign}
            code="after"
            testID={testID && `${testID}-value`}
          />
        </View>
        <View style={styles.split}>
          {tiles.map((tile) => (
            <View key={tile.label} style={[styles.tile, { backgroundColor: colors.fieldBg }]}>
              <View style={styles.tileHead}>
                {tile.icon && (
                  <Icon name={tile.icon} size={14} color={tile.iconColor ?? colors.textSecondary} />
                )}
                <Text style={[typography.label, styles.tileLabel, { color: colors.textSecondary }]}>
                  {tile.label}
                </Text>
              </View>
              <AmountText value={tile.value} size="tile" sign={sign} />
            </View>
          ))}
        </View>
      </Surface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  caption: {
    fontSize: 11,
    letterSpacing: 0.5,
  },
  range: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  linkLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  value: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  split: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: spacing.xs,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tileLabel: {
    letterSpacing: 0.3,
  },
});
