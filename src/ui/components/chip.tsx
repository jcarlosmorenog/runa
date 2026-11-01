import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '../primitives/icon';
import { radius, spacing, useTheme } from '../tokens';
import { CategoryIcon } from './category-icon';

type ChipProps = {
  label: string;
  /** Category-style tile on the left (the movement label's icon + color). */
  tile?: { icon: string; color: string };
  /** Small trailing hint, e.g. "auto". */
  tag?: string;
  accessibilityLabel?: string;
  /** A chip that opens a choice shows ⌄; one that just fills a value (amount chips) doesn't. */
  opensChoice?: boolean;
  onPress: () => void;
  testID?: string;
};

/** A compact pill: opens a choice (the transfer's Label chip) or fills a value (Pay card amounts). */
export function Chip({
  label,
  tile,
  tag,
  accessibilityLabel,
  opensChoice = true,
  onPress,
  testID,
}: ChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      testID={testID}
      hitSlop={8}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: colors.fieldBg },
        pressed && styles.pressed,
      ]}
    >
      {tile && <CategoryIcon icon={tile.icon} color={tile.color} size="micro" />}
      <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
      {tag && <Text style={[styles.tag, { color: colors.textTertiary }]}>{tag}</Text>}
      {opensChoice && <Icon name="chevron-down" size={15} color={colors.textTertiary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    minHeight: 28,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radius.list - 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  tag: {
    fontSize: 11,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.7,
  },
});
