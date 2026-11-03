import type { ReminderCopy } from '@/application/reminders';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';

/** Flow 9 F: "BBVA Oro · MXN 9,320.00 due in 3 days." — no amount while Hide amounts is on. */
export function useReminderCopy(): ReminderCopy {
  const { t } = useT();
  return (reminder) => {
    const amount = reminder.amount
      ? `${reminder.amount.currency} ${formatAmount(reminder.amount, 'negativeOnly')}`
      : null;
    const values = { name: reminder.name, amount, count: reminder.daysLeft };
    const key =
      reminder.kind === 'due_today'
        ? amount
          ? 'notifications.due'
          : 'notifications.dueHidden'
        : reminder.kind === 'card_due'
          ? amount
            ? 'notifications.card'
            : 'notifications.cardHidden'
          : amount
            ? 'notifications.cardToday'
            : 'notifications.cardTodayHidden';
    return { title: t('notifications.title_reminder'), body: t(key, values) };
  };
}
