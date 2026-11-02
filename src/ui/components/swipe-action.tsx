import { Pressable, StyleSheet, Text } from 'react-native';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { spacing, useTheme } from '../tokens';

type SwipeActionProps = {
  label: string;
  icon: IconName;
  /** Delete is red; Skip is gray (Flow 4 A). */
  tone: 'destructive' | 'neutral';
  methods: SwipeableMethods;
  onPress: () => void;
};

/** The action a row reveals when swiped left. */
export function SwipeAction({ label, icon, tone, methods, onPress }: SwipeActionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        methods.close();
        onPress();
      }}
      style={[
        styles.action,
        { backgroundColor: tone === 'destructive' ? colors.expense : colors.textTertiary },
      ]}
    >
      <Icon name={icon} size={20} color={colors.onColor} />
      <Text style={[styles.actionLabel, { color: colors.onColor }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
});
