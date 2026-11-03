import type { Money } from '../money';
import type { TimeOfDay } from '../ports/local-calendar';
import { type LocalDate, addDays } from '../time';

/** Flow 9 F · Reminder settings, kept on this device. */
export type ReminderSettings = {
  /** Scheduled entries and loan payments due today, at `time`. */
  readonly dueDay: { readonly enabled: boolean; readonly time: TimeOfDay };
  /** Card statements: `daysBefore` the due day and (optionally) on it, at the due-day time. */
  readonly card: {
    readonly enabled: boolean;
    readonly daysBefore: 1 | 3 | 5;
    readonly onDueDay: boolean;
  };
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  dueDay: { enabled: true, time: { hours: 9, minutes: 0 } },
  card: { enabled: true, daysBefore: 3, onDueDay: true },
};

/** Something due: a scheduled entry or loan payment (Rent · MXN 18,000.00). */
export type DueItem = {
  readonly id: string;
  readonly name: string;
  readonly amount: Money;
  readonly dueOn: LocalDate;
};

/** A card's current statement; `toPay` 0 = paid (no reminder). */
export type CardDue = {
  readonly accountId: string;
  readonly name: string;
  readonly toPay: Money;
  readonly dueOn: LocalDate;
};

/** One local notification. `amount` is dropped when Hide amounts is on. */
export type Reminder = {
  readonly id: string;
  readonly day: LocalDate;
  readonly time: TimeOfDay;
  readonly kind: 'due_today' | 'card_due' | 'card_due_today';
  readonly name: string;
  readonly amount: Money | null;
  readonly daysLeft: number;
  /** Where a tap goes (an app route). */
  readonly url: string;
};

/** iOS keeps at most 64 pending local notifications; stay under it. */
export const MAX_REMINDERS = 60;

const later = (a: Reminder, b: Reminder) =>
  a.day.localeCompare(b.day) || a.time.hours - b.time.hours || a.time.minutes - b.time.minutes;

/**
 * Flow 9 F: the reminders to schedule from now on, soonest first and capped. Nothing in the past;
 * a paid statement gets none; amounts follow Hide amounts.
 */
export function planReminders(input: {
  settings: ReminderSettings;
  due: readonly DueItem[];
  cards: readonly CardDue[];
  today: LocalDate;
  /** Minutes since midnight now, so today's reminder isn't scheduled after its time. */
  nowMinutes: number;
  hideAmounts: boolean;
}): Reminder[] {
  const { settings, today, nowMinutes, hideAmounts } = input;
  const time = settings.dueDay.time;
  const upcoming = (day: LocalDate) =>
    day > today || (day === today && time.hours * 60 + time.minutes > nowMinutes);
  const amount = (value: Money) => (hideAmounts ? null : value);
  const reminders: Reminder[] = [];
  if (settings.dueDay.enabled) {
    for (const item of input.due) {
      if (!upcoming(item.dueOn)) continue;
      reminders.push({
        id: `due:${item.id}`,
        day: item.dueOn,
        time,
        kind: 'due_today',
        name: item.name,
        amount: amount(item.amount),
        daysLeft: 0,
        url: '/review',
      });
    }
  }
  if (settings.card.enabled) {
    for (const card of input.cards) {
      if (card.toPay.amountMinor <= 0) continue;
      const before = addDays(card.dueOn, -settings.card.daysBefore);
      const days: [LocalDate, number][] = [[before, settings.card.daysBefore]];
      if (settings.card.onDueDay) days.push([card.dueOn, 0]);
      for (const [day, daysLeft] of days) {
        if (!upcoming(day)) continue;
        reminders.push({
          id: `card:${card.accountId}:${day}`,
          day,
          time,
          kind: daysLeft === 0 ? 'card_due_today' : 'card_due',
          name: card.name,
          amount: amount(card.toPay),
          daysLeft,
          url: `/accounts/${card.accountId}`,
        });
      }
    }
  }
  return reminders.sort(later).slice(0, MAX_REMINDERS);
}
