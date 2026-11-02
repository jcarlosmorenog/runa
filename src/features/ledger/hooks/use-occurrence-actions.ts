import { NotificationFeedbackType, notificationAsync } from 'expo-haptics';

import type { ConfirmInput, OccurrenceReceipt } from '@/application/schedules';
import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import { lastMonthNote } from '@/shared/due-copy';
import { formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

import { rowParts } from '../components/entry-row';

/** The kinds a scheduled row can be; the Confirm button and toast follow them (Flow 4 B). */
export type ConfirmKind =
  'expense' | 'income' | 'transfer' | 'card_payment' | 'exchange' | 'loan_payment';

export function confirmKind(entry: DayEntry): ConfirmKind {
  const kind = entry.kind;
  return kind === 'expense' ||
    kind === 'income' ||
    kind === 'card_payment' ||
    kind === 'exchange' ||
    kind === 'loan_payment'
    ? kind
    : 'transfer';
}

/**
 * Confirm, Skip once and Confirm all for scheduled entries (Flow 4 A, B): haptic, toast with
 * Undo. Each returns whether it worked, so a sheet knows when to close.
 */
export function useOccurrenceActions() {
  const services = useServices();
  const { t, language } = useT();
  const toast = useToast();
  const today = services.calendar.today();

  function failed() {
    void notificationAsync(NotificationFeedbackType.Error);
    toast.show({ message: t('confirm.failed'), icon: 'circle-alert' });
  }

  function undoable(message: string, receipts: readonly OccurrenceReceipt[]) {
    toast.show({
      message,
      action: {
        label: t('quickAdd.undo'),
        onPress: () =>
          void (async () => {
            for (const receipt of [...receipts].reverse()) await services.undoOccurrence(receipt);
          })(),
      },
    });
  }

  /** `named`: the Review list's toast names the entry (Rent confirmed); the sheet names the kind. */
  async function confirm(
    entry: DayEntry,
    input: Omit<ConfirmInput, 'id'> = {},
    { named = false } = {},
  ): Promise<boolean> {
    let receipt: OccurrenceReceipt;
    try {
      receipt = await services.confirmOccurrence({ id: entry.id, ...input });
    } catch {
      failed();
      return false;
    }
    void notificationAsync(NotificationFeedbackType.Success);
    undoable(
      lastMonthNote(t, language, receipt.transaction.occurredOn, today) ??
        (named
          ? t('confirm.confirmedTitle', { title: rowParts(entry, t).title })
          : t(`confirm.done.${confirmKind(entry)}`)),
      [receipt],
    );
    return true;
  }

  /** A grouped backlog (Rent · 3 due): each keeps its own date; one Undo for all. */
  async function confirmAll(entries: readonly DayEntry[]): Promise<boolean> {
    const receipts: OccurrenceReceipt[] = [];
    try {
      for (const entry of entries) {
        receipts.push(await services.confirmOccurrence({ id: entry.id }));
      }
    } catch {
      for (const receipt of receipts.reverse()) await services.undoOccurrence(receipt);
      failed();
      return false;
    }
    void notificationAsync(NotificationFeedbackType.Success);
    undoable(t('review.allConfirmed', { count: receipts.length }), receipts);
    return true;
  }

  async function skip(entry: DayEntry): Promise<boolean> {
    let receipt: OccurrenceReceipt;
    try {
      receipt = await services.skipOccurrence(entry.id);
    } catch {
      failed();
      return false;
    }
    undoable(
      receipt.next
        ? t('confirm.skippedNext', { date: formatDayMonth(receipt.next, language) })
        : t('confirm.skipped'),
      [receipt],
    );
    return true;
  }

  return { confirm, confirmAll, skip };
}
