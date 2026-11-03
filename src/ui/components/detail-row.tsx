import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import {
  MIN_TOUCH_TARGET,
  categoryColors,
  isCategoryColor,
  radius,
  spacing,
  useTheme,
} from '../tokens';

type DetailRowProps = {
  icon: IconName;
  /** A category color for a colored icon tile (Settings rows); gray otherwise. */
  tile?: string;
  label: string;
  /** Text value, or a custom control (a date picker). */
  value?: string;
  children?: ReactNode;
  /** Small tile or dot before the value. */
  leading?: ReactNode;
  /** Opens a picker; rows without it are read-only. */
  onPress?: () => void;
  /** Error under the row: icon + text, never color alone (Flow 2 D). */
  error?: string;
  /** Red label and value: Sign out, a sync problem (Flow 9 A). */
  danger?: boolean;
  testID?: string;
};

/** A row of the Edit sheet's details card: icon · label · value ›. */
export function DetailRow({
  icon,
  tile,
  label,
  value,
  children,
  leading,
  onPress,
  error,
  danger = false,
  testID,
}: DetailRowProps) {
  const { colors } = useTheme();
  const red = !!error || danger;
  const content = (
    <>
      <View
        style={[
          styles.iconWrap,
          {
            backgroundColor: tile && isCategoryColor(tile) ? categoryColors[tile] : colors.fieldBg,
          },
        ]}
      >
        <Icon
          name={icon}
          size={17}
          color={red && !tile ? colors.expense : tile ? colors.onColor : colors.textSecondary}
        />
      </View>
      <Text style={[styles.label, { color: red ? colors.expense : colors.textSecondary }]}>
        {label}
      </Text>
      <View style={styles.value}>
        {leading}
        {value !== undefined && (
          <Text
            numberOfLines={1}
            style={[styles.valueText, { color: red ? colors.expense : colors.textPrimary }]}
          >
            {value}
          </Text>
        )}
        {children}
        {onPress && <Icon name="chevron-right" size={18} color={colors.textTertiary} />}
      </View>
    </>
  );
  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[label, value].filter(Boolean).join(', ')}
          onPress={onPress}
          testID={testID}
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fieldBg }]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row} testID={testID}>
          {content}
        </View>
      )}
      {error && <FieldError text={error} />}
    </View>
  );
}

/** Inline validation message: icon + text in the expense color. */
export function FieldError({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="alert" testID={testID} style={styles.error}>
      <Icon name="circle-alert" size={14} color={colors.expense} />
      <Text style={[styles.errorText, { color: colors.expense }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: Math.max(52, MIN_TOUCH_TARGET),
    paddingHorizontal: spacing.gutter,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.tileMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
  },
  value: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  valueText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
});
