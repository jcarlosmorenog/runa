import { StyleSheet, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useServices } from '@/di';
import { billedInstallments } from '@/domain/finance';
import { dueState } from '@/domain/schedules';
import type { DayEntry } from '@/domain/ports';
import { type Money, displayRate } from '@/domain/money';
import {
  type AmountSign,
  formatAmount,
  formatDecimal,
  formatQuantity,
  spokenAmount,
} from '@/shared/format';
import { useAmountsMasked, useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { DUE_TONE, dueBadge } from '@/shared/due-copy';
import { repeatBadge } from '@/shared/repeat-copy';
import {
  AmountText,
  Badge,
  CategoryIcon,
  DirectionIcon,
  Icon,
  ListRow,
  SwipeAction,
  spacing,
  useTheme,
} from '@/ui';

type Translate = ReturnType<typeof useT>['t'];
type Format = (value: Money, sign?: AmountSign) => string;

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
  /** In an account's activity: a purchase shows that account's side (−100,000 in BBVA). */
  accountId?: string;
};

/** One day-list row (Flow 2 C, Flow 3 D). Swipe ← or the VoiceOver action deletes it. */
export function EntryRow({
  entry,
  onOpen,
  onMenu,
  onDuplicate,
  onDelete,
  selection,
  accountId,
}: EntryRowProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const hidden = useAmountsMasked();
  const today = useServices().calendar.today();
  const masked = useMaskedAmounts();
  const row = rowParts(entry, t, masked.formatAmount);
  const side =
    accountId && accountId !== entry.toAccount?.id ? entry.accountAmounts?.[accountId] : undefined;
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
                  amount: masked.formatAmount(entry.fee, 'negativeOnly'),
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
          value={side ?? entry.amount}
          code="below"
          // Moves are neither income nor expense: neutral and unsigned (Flow 3 D).
          colored={!entry.toAccount}
          sign={entry.toAccount ? 'negativeOnly' : 'exceptZero'}
        />
      }
      accessibilityLabel={[
        row.a11y(spoken(side ?? entry.amount)),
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
  // A purchase isn't deleted from a row (Flow 6 H): no swipe.
  if (selection || entry.kind === 'asset_purchase') {
    return <View style={{ backgroundColor: colors.surface }}>{content}</View>;
  }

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
/** `amount` formats the money inside subtitles (masked on display screens). */
export function rowParts(entry: DayEntry, t: Translate, amount: Format = formatAmount) {
  if (entry.kind === 'asset_purchase') return purchaseRow(entry, t);
  if (entry.kind === 'asset_sale') return saleRow(entry, t);
  if (entry.kind === 'lending' || entry.kind === 'lending_repayment')
    return lendingRow(entry, t, amount);
  if (entry.kind === 'investment_buy' || entry.kind === 'investment_sell') {
    return tradeRow(entry, t);
  }
  if (entry.kind === 'revaluation') return revaluationRow(entry, t);
  if (entry.toAccount) return moveRow(entry, t, amount);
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

function moveRow(entry: DayEntry, t: Translate, amount: Format) {
  const loan = entry.kind === 'loan_payment';
  // A loan payment outside the series is an extra payment to principal (S11).
  const labelName =
    entry.category?.name ??
    t(loan ? (entry.scheduleId ? 'loans.payment' : 'loans.extraPayment') : 'ledger.transfer');
  const to = entry.toAccount?.name ?? '';
  const exchange =
    entry.sent && entry.fxRate
      ? ` · ${amount(entry.sent, 'negativeOnly')} ${entry.sent.currency} @ ${displayRate(entry.fxRate)}`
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

/**
 * Flow 5 F: "Buy NVDA · 10 × 180.00 · Wise" / "Sell NVDA · 4 × 200.00 · cash"; the other side is
 * the payer or receiver (cash when it's the account's own). Neutral amount, like a move.
 */
function tradeRow(entry: DayEntry, t: Translate) {
  const trade = entry.trade!;
  const sell = entry.kind === 'investment_sell';
  const other = sell ? entry.toAccount : entry.account;
  const own = entry.account.id === entry.toAccount?.id;
  const title = t(sell ? 'invest.sellTitle' : 'invest.buyTitle', { symbol: trade.symbol });
  const route = `${formatQuantity(trade.quantity)} × ${formatDecimal(trade.price)} · ${own ? t('invest.cash') : (other?.name ?? '')}`;
  return {
    title,
    route,
    leading: <CategoryIcon icon={sell ? 'circle-dollar-sign' : 'shopping-cart'} color="teal" />,
    a11y: (amount: string) =>
      t('ledger.rowA11y', { type: title, details: route.replace(' × ', ' times '), amount }),
  };
}

/** Flow 5 F: Revalued · not in Net balance; the change in value. */
function revaluationRow(entry: DayEntry, t: Translate) {
  const label = t('invest.revalued');
  return {
    title: entry.description || label,
    route: t('ledger.notInNetBalance'),
    leading: <CategoryIcon icon="refresh-cw" color="teal" />,
    a11y: (amount: string) =>
      t('ledger.rowA11y', { type: label, details: t('ledger.notInNetBalance'), amount }),
  };
}

/** Flow 6 H: the asset's name and icon; "BBVA Débito + Crédito Mazda → Mazda CX-5"; neutral price. */
function purchaseRow(entry: DayEntry, t: Translate) {
  const asset = entry.toAccount;
  const from = [entry.account.name, entry.alsoFrom?.name].filter(Boolean).join(' + ');
  return {
    title: entry.description || asset?.name || t('purchase.title'),
    route: `${from} → ${asset?.name ?? ''}`,
    leading: <CategoryIcon icon={asset?.icon ?? 'gem'} color={asset?.color ?? 'gray'} />,
    a11y: (amount: string) =>
      t('ledger.moveA11y', { type: t('purchase.title'), from, to: asset?.name ?? '', amount }),
  };
}

/** Flow 5 G: "Sold Mazda CX-5 · Mazda CX-5 → BBVA Débito", or closed with nothing back. */
function saleRow(entry: DayEntry, t: Translate) {
  const asset = entry.account;
  const title = entry.description || t('assets.soldTitle', { name: asset.name });
  const route = entry.toAccount
    ? `${asset.name} → ${entry.toAccount.name}`
    : t('ledger.notInNetBalance');
  return {
    title,
    route,
    leading: <CategoryIcon icon={asset.icon ?? 'gem'} color={asset.color ?? 'gray'} />,
    a11y: (amount: string) => t('ledger.rowA11y', { type: title, details: route, amount }),
  };
}

/**
 * Flow 5 G: "Lent · BBVA Débito → Préstamo Juan" / "Repayment · Préstamo Juan → BBVA Débito ·
 * incl. 200.00 interest"; neutral amount, like a move (only the interest is income).
 */
function lendingRow(entry: DayEntry, t: Translate, amount: Format) {
  const repayment = entry.kind === 'lending_repayment';
  const lent = repayment ? entry.account : entry.toAccount;
  const interest = entry.split?.interest;
  const title = entry.description || t(repayment ? 'lending.repaymentTitle' : 'lending.lentTitle');
  const route = [
    `${entry.account.name} → ${entry.toAccount?.name ?? ''}`,
    interest && interest.amountMinor > 0
      ? t('lending.inclInterest', { amount: amount(interest, 'negativeOnly') })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    title,
    route,
    leading: <CategoryIcon icon={lent?.icon ?? 'hand-coins'} color={lent?.color ?? 'gray'} />,
    a11y: (amount: string) => t('ledger.rowA11y', { type: title, details: route, amount }),
  };
}

const styles = StyleSheet.create({
  selectLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
