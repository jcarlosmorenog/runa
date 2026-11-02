import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { type Money, subtract } from '@/domain/money';
import { amountInputText, formatAmount, formatDayMonth, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Chip, Notice, spacing, typography, useTheme } from '@/ui';

type CardPaymentChipsProps = {
  cardId: string;
  cardName: string;
  /** The amount field's text and setter (quick add or the Pay sheet). */
  amountText: string;
  setAmountText: (text: string) => void;
  /** Confirming a scheduled payment: its amount is the first chip and Total balance goes (Flow 4 B). */
  scheduled?: Money;
};

/**
 * Flow 3 B: when To is a credit card, the due line, the amount chips To avoid interest · Total
 * balance · Custom, and the helper or overpay note. Shared by quick add and the Pay sheet.
 */
export function CardPaymentChips({
  cardId,
  cardName,
  amountText,
  setAmountText,
  scheduled,
}: CardPaymentChipsProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const status = useObservable(services.ledger.cardStatus(cardId, services.calendar.today()));
  if (!status) return null;

  const amount = parseAmountInput(amountText, status.owed.currency);
  const money = (value: Money) => `${value.currency} ${formatAmount(value, 'negativeOnly')}`;
  const fill = (value: Money) => setAmountText(amountInputText(value));
  const due = formatDayMonth(status.statement.dueOn, language);
  const dueLine =
    status.badge === 'overdue'
      ? t('cards.dueLineOverdue', { name: cardName, day: due })
      : status.daysLeft === 0
        ? t('cards.dueLineToday', { name: cardName })
        : t('cards.dueLine', { name: cardName, count: status.daysLeft, day: due });
  // Paying what the bank asks for is never "too much", even if Runa's balance is lower.
  const ceiling = status.toPay.amountMinor > status.owed.amountMinor ? status.toPay : status.owed;
  const over = amount ? subtract(amount, ceiling) : null;

  return (
    <View style={styles.block} testID="card-payment-chips">
      {status.badge !== null && status.badge !== 'paid' && (
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{dueLine}</Text>
      )}
      <View style={styles.chips}>
        {scheduled && (
          <Chip
            label={t('confirm.scheduledChip')}
            tag={money(scheduled)}
            opensChoice={false}
            onPress={() => fill(scheduled)}
            testID="pay-chip-scheduled"
          />
        )}
        {status.toPay.amountMinor > 0 ? (
          <Chip
            label={t('cards.chipAvoid')}
            tag={money(status.toPay)}
            opensChoice={false}
            onPress={() => fill(status.toPay)}
            testID="pay-chip-avoid"
          />
        ) : (
          status.badge === 'paid' && (
            <Chip label={t('cards.paidToast')} tag="✓" opensChoice={false} onPress={() => {}} />
          )
        )}
        {!scheduled && status.owed.amountMinor > 0 && (
          <Chip
            label={t('cards.chipTotal')}
            tag={money(status.owed)}
            opensChoice={false}
            onPress={() => fill(status.owed)}
            testID="pay-chip-total"
          />
        )}
        <Chip
          label={t('cards.chipCustom')}
          opensChoice={false}
          onPress={() => setAmountText('')}
          testID="pay-chip-custom"
        />
      </View>
      {over && over.amountMinor > 0 ? (
        <Notice
          tone="warning"
          text={t('cards.overpay', { amount: money(over) })}
          testID="pay-overpay"
        />
      ) : (
        status.toPay.amountMinor > 0 && <Notice text={t('cards.helper')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
});
