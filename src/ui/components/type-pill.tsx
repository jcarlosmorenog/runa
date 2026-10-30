import { StyleSheet, Text, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { Icon } from '../primitives/icon';
import { spacing, useTheme } from '../tokens';

type Tone = 'expense' | 'income' | 'move';

const ICONS: Record<Tone, IconName> = {
  expense: 'arrow-up-right',
  income: 'arrow-down-left',
  move: 'arrow-left-right',
};

/** EXPENSE / INCOME / TRANSFER pill on top of the Edit sheet's amount card. */
export function TypePill({ label, tone }: { label: string; tone: Tone }) {
  const { colors } = useTheme();
  const color =
    tone === 'expense' ? colors.expense : tone === 'income' ? colors.income : colors.textSecondary;
  const background =
    tone === 'expense'
      ? colors.expenseSoft
      : tone === 'income'
        ? colors.accentSoft
        : colors.fieldBg;
  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Icon name={ICONS[tone]} size={14} color={color} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.sm,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 20,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
});
