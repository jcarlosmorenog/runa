import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import type { DayEntry } from '@/domain/ports';
import { spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import {
  AmountText,
  Badge,
  CategoryIcon,
  DirectionIcon,
  Icon,
  ListRow,
  spacing,
  useTheme,
} from '@/ui';

type EntryRowProps = {
  entry: DayEntry;
  onDelete: (entry: DayEntry) => void;
};

/** Flow 2 C: icon, title, route, badges, signed amount in the account's currency. Swipe ← Delete. */
export function EntryRow({ entry, onDelete }: EntryRowProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const hidden = useHideAmounts((s) => s.hidden);

  const categoryName = entry.category?.name ?? t('ledger.uncategorized');
  const title = entry.description || categoryName;
  const route =
    entry.kind === 'income'
      ? `${categoryName} → ${entry.account.name}`
      : `${entry.account.name} → ${categoryName}`;
  const scheduled = entry.status === 'scheduled';

  // Read as words, not arrows: "Expense, Tacos El Güero, Food, BBVA Débito, -250.00 Mexican pesos".
  const details = [title, title === categoryName ? null : categoryName, entry.account.name]
    .filter(Boolean)
    .join(', ');
  const label = t(scheduled ? 'ledger.rowScheduledA11y' : 'ledger.rowA11y', {
    type: t(entry.kind === 'income' ? 'quickAdd.income' : 'quickAdd.expense'),
    details,
    amount: hidden ? t('amount.hidden') : spokenAmount(entry.amount, language),
  });

  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <DeleteAction
          label={t('ledger.delete')}
          methods={methods}
          onPress={() => onDelete(entry)}
        />
      )}
    >
      {/* Opaque, so the Delete action stays hidden until the row is swiped. */}
      <View style={{ backgroundColor: colors.surface }}>
        <ListRow
          title={title}
          subtitle={route}
          leading={
            entry.category ? (
              <CategoryIcon icon={entry.category.icon} color={entry.category.color} />
            ) : (
              <DirectionIcon direction={entry.amount.amountMinor < 0 ? 'out' : 'in'} />
            )
          }
          badges={scheduled ? <Badge label={t('ledger.scheduled')} icon="clock" /> : undefined}
          trailing={<AmountText value={entry.amount} code="below" />}
          accessibilityLabel={label}
          accessibilityActions={[{ name: 'delete', label: t('ledger.delete') }]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'delete') onDelete(entry);
          }}
          testID={`entry-${entry.seq}`}
        />
      </View>
    </Swipeable>
  );
}

type DeleteActionProps = {
  label: string;
  methods: SwipeableMethods;
  onPress: () => void;
};

function DeleteAction({ label, methods, onPress }: DeleteActionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        methods.close();
        onPress();
      }}
      style={[styles.action, { backgroundColor: colors.expense }]}
    >
      <Icon name="trash" size={20} color={colors.onColor} />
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
