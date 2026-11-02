import { Pressable, StyleSheet, Text, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useServices } from '@/di';
import { billedInstallments } from '@/domain/finance';
import { dueState } from '@/domain/schedules';
import type { DayEntry } from '@/domain/ports';
import { displayRate } from '@/domain/money';
import { formatAmount, spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { DUE_TONE, dueBadge } from '@/shared/due-copy';
import { repeatBadge } from '@/shared/repeat-copy';
import {
  AmountText,
  Badge,
  CategoryIcon,
  DirectionIcon,
  Icon,
  type IconName,
  ListRow,
  spacing,
  useTheme,
} from '@/ui';

type Translate = ReturnType<typeof useT>['t'];

type EntryRowProps = {
  entry: DayEntry;
  /** Tap: the Edit sheet (Flow 2 D). */
  onOpen: (entry: DayEntry) => void;
  /** Long press: Edit · Duplicate to today · Delete. */
  onMenu: (entry: DayEntry) => void;
  onDuplicate: (entry: DayEntry) => void;
  onDelete: (entry: DayEntry) => void;
  /** Select mode (Flow 7 F): tap toggles, a check shows, no swipe or menu. */
  selection?: { selected: boolean; onToggle: () => void };
};

/** One day-list row (Flow 2 C, Flow 3 D). Swipe ← or the VoiceOver action deletes it. */
export function EntryRow({
  entry,
  onOpen,
  onMenu,
  onDuplicate,
  onDelete,
  selection,
}: EntryRowProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const hidden = useHideAmounts((s) => s.hidden);
  const today = useServices().calendar.today();
  const row = rowParts(entry, t);
  // Scheduled rows read Scheduled, Due or Overdue by their day (Flow 4 E).
  const due = entry.status === 'scheduled' ? dueState(entry.occurredOn, today) : null;
  const scheduled = due !== null;
  const spoken = (money: DayEntry['amount']) =>
    hidden ? t('amount.hidden') : spokenAmount(money, language);

  const content = (
    <ListRow
      title={row.title}
      subtitle={row.route}
      leading={
        selection ? (
          <View style={styles.selectLeading}>
            <Icon
              name={selection.selected ? 'circle-check' : 'circle'}
              size={22}
              color={selection.selected ? colors.accent : colors.textTertiary}
            />
            {row.leading}
          </View>
        ) : (
          row.leading
        )
      }
      badges={
        scheduled || entry.fee || entry.installments || entry.repeat ? (
          <>
            {entry.repeat && <Badge label={repeatBadge(t, entry.repeat)} icon="repeat" />}
            {entry.installments && (
              <Badge
                label={t('ledger.msiBadge', {
                  billed: billedInstallments(entry.installments, today),
                  months: entry.installments.months,
                })}
              />
            )}
            {entry.fee && (
              <Badge
                tone="expense"
                label={t('ledger.feeBadge', {
                  amount: formatAmount(entry.fee, 'negativeOnly'),
                })}
              />
            )}
            {due && (
              <Badge
                label={dueBadge(t, due)}
                icon={due === 'overdue' ? 'circle-alert' : 'clock'}
                tone={DUE_TONE[due]}
              />
            )}
          </>
        ) : undefined
      }
      trailing={
        <AmountText
          value={entry.amount}
          code="below"
          // Moves are neither income nor expense: neutral and unsigned (Flow 3 D).
          colored={!entry.toAccount}
          sign={entry.toAccount ? 'negativeOnly' : 'exceptZero'}
        />
      }
      accessibilityLabel={[
        row.a11y(spoken(entry.amount)),
        entry.fee && t('ledger.feeA11y', { amount: spoken(entry.fee) }),
        due && dueBadge(t, due).toLowerCase(),
        entry.repeat && t('repeat.a11y', { cadence: repeatBadge(t, entry.repeat).toLowerCase() }),
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={selection ? selection.onToggle : () => onOpen(entry)}
      onLongPress={selection ? undefined : () => onMenu(entry)}
      selected={selection?.selected}
      // The long-press menu for VoiceOver: the Actions rotor (Flow 2 C accessibility).
      accessibilityActions={
        selection
          ? undefined
          : [
              { name: 'duplicate', label: t('edit.menuDuplicate') },
              { name: 'delete', label: t('ledger.delete') },
            ]
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'duplicate') onDuplicate(entry);
        if (event.nativeEvent.actionName === 'delete') onDelete(entry);
      }}
      testID={`entry-${entry.seq}`}
    />
  );
  if (selection) return <View style={{ backgroundColor: colors.surface }}>{content}</View>;

  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <SwipeAction
          label={t('ledger.delete')}
          icon="trash"
          tone="destructive"
          methods={methods}
          onPress={() => onDelete(entry)}
        />
      )}
    >
      {/* Opaque, so the Delete action stays hidden until the row is swiped. */}
      <View style={{ backgroundColor: colors.surface }}>{content}</View>
    </Swipeable>
  );
}

/** Title, route, icon and spoken label of a row, whatever its kind (shared with the Review list). */
export function rowParts(entry: DayEntry, t: Translate) {
  if (entry.toAccount) return moveRow(entry, t);
  return entry.kind === 'adjustment' ? adjustmentRow(entry, t) : entryRow(entry, t);
}

/** Expense / income: category icon (or direction arrow), Account → Category or the reverse. */
function entryRow(entry: DayEntry, t: Translate) {
  const categoryName = entry.category?.name ?? t('ledger.uncategorized');
  const title = entry.description || categoryName;
  // Read as words, not arrows: "Expense, Tacos El Güero, Food, BBVA Débito, -250.00 Mexican pesos".
  const details = [title, title === categoryName ? null : categoryName, entry.account.name]
    .filter(Boolean)
    .join(', ');
  return {
    title,
    route:
      entry.kind === 'income'
        ? `${categoryName} → ${entry.account.name}`
        : `${entry.account.name} → ${categoryName}`,
    leading: entry.category ? (
      <CategoryIcon icon={entry.category.icon} color={entry.category.color} />
    ) : (
      <DirectionIcon direction={entry.amount.amountMinor < 0 ? 'out' : 'in'} />
    ),
    a11y: (amount: string) =>
      t('ledger.rowA11y', {
        type: t(entry.kind === 'income' ? 'quickAdd.income' : 'quickAdd.expense'),
        details,
        amount,
      }),
  };
}

/** Transfer, card payment, exchange: label icon, From → To (+ sent @ rate on an exchange). */
/** A balance adjustment (Flow 5 H): its label, and a reminder that it isn't in Net balance. */
function adjustmentRow(entry: DayEntry, t: Translate) {
  const label = entry.category?.name ?? t('ledger.adjustment');
  return {
    title: entry.description || label,
    route: t('ledger.notInNetBalance'),
    leading: (
      <CategoryIcon
        icon={entry.category?.icon ?? 'sliders-horizontal'}
        color={entry.category?.color ?? 'slate'}
      />
    ),
    a11y: (amount: string) =>
      t('ledger.rowA11y', { type: label, details: t('ledger.notInNetBalance'), amount }),
  };
}

function moveRow(entry: DayEntry, t: Translate) {
  const loan = entry.kind === 'loan_payment';
  // A loan payment outside the series is an extra payment to principal (S11).
  const labelName =
    entry.category?.name ??
    t(loan ? (entry.scheduleId ? 'loans.payment' : 'loans.extraPayment') : 'ledger.transfer');
  const to = entry.toAccount?.name ?? '';
  const exchange =
    entry.sent && entry.fxRate
      ? ` · ${formatAmount(entry.sent, 'negativeOnly')} ${entry.sent.currency} @ ${displayRate(entry.fxRate)}`
      : '';
  return {
    title: entry.description || labelName,
    route: `${entry.account.name} → ${to}${exchange}`,
    leading: (
      <CategoryIcon
        icon={entry.category?.icon ?? (loan ? 'hand-coins' : 'arrow-left-right')}
        color={entry.category?.color ?? (loan ? 'pink' : 'gray')}
      />
    ),
    a11y: (amount: string) =>
      t('ledger.moveA11y', { type: labelName, from: entry.account.name, to, amount }),
  };
}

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
  selectLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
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
