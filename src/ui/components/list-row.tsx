import type { ReactNode } from 'react';
import {
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import {
  ACCESSIBILITY_FONT_SCALE,
  MIN_TOUCH_TARGET,
  spacing,
  tileSize,
  typography,
  useTheme,
} from '../tokens';

type ListRowProps = {
  title: string;
  /** Second line, e.g. the route `BBVA Débito → Food`. */
  subtitle?: string;
  /** Icon tile (CategoryIcon, DirectionIcon). */
  leading?: ReactNode;
  /** Badges shown after the subtitle. */
  badges?: ReactNode;
  /** Right side: AmountText, chevron, lock. */
  trailing?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Picker rows: the current choice (VoiceOver says "selected"). */
  selected?: boolean;
  /** Extra left padding, for subcategories. */
  indent?: number;
  /** Read as one element; defaults to the row's texts in order. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** Swipe and long-press actions for the VoiceOver Actions rotor. */
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  testID?: string;
};

/**
 * One row of a grouped list (day list, categories, accounts). At accessibility text sizes the
 * trailing content moves under the title so nothing truncates (Flow 2 QA · AX5).
 */
export function ListRow({
  title,
  subtitle,
  leading,
  badges,
  trailing,
  onPress,
  onLongPress,
  selected,
  indent = 0,
  accessibilityLabel,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  testID,
}: ListRowProps) {
  const { colors } = useTheme();
  const stacked = useWindowDimensions().fontScale >= ACCESSIBILITY_FONT_SCALE;
  const lines = stacked ? undefined : 1;
  const rowStyle = [
    styles.row,
    stacked && styles.rowStacked,
    indent > 0 && { paddingLeft: spacing.gutter + indent },
  ];
  const a11y = {
    accessible: true,
    accessibilityState: selected === undefined ? undefined : { selected },
    accessibilityLabel,
    accessibilityHint,
    accessibilityActions,
    onAccessibilityAction,
    testID,
  };
  const content = (
    <>
      {leading}
      <View style={styles.middle}>
        <Text numberOfLines={lines} style={[typography.body, { color: colors.textPrimary }]}>
          {title}
        </Text>
        {(subtitle || badges) && (
          <View style={styles.subtitleLine}>
            {subtitle && (
              <Text
                numberOfLines={lines}
                style={[typography.subhead, styles.subtitle, { color: colors.textSecondary }]}
              >
                {subtitle}
              </Text>
            )}
            {badges}
          </View>
        )}
        {stacked && trailing && <View style={styles.trailingStacked}>{trailing}</View>}
      </View>
      {!stacked && trailing}
    </>
  );

  // A row without an action is a plain view: a disabled Pressable would read as "dimmed".
  if (!onPress && !onLongPress) {
    return (
      <View {...a11y} style={rowStyle}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      {...a11y}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [...rowStyle, pressed && { backgroundColor: colors.fieldBg }]}
    >
      {content}
    </Pressable>
  );
}

type ListDividerProps = {
  /** Where the line starts: past the leading tile by default. */
  inset?: number;
};

const DEFAULT_INSET = spacing.gutter + tileSize.large + spacing.xl;

/** Hairline between ListRows, aligned with the text. */
export function ListDivider({ inset = DEFAULT_INSET }: ListDividerProps) {
  const { colors } = useTheme();
  return <View style={[styles.divider, { marginLeft: inset, backgroundColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.gutter,
  },
  rowStacked: {
    alignItems: 'flex-start',
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  subtitleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  subtitle: {
    flexShrink: 1,
  },
  trailingStacked: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  divider: {
    height: 1,
  },
});
