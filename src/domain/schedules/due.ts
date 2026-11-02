import type { TransactionStatus } from '../ledger/transaction';
import { type LocalDate, daysBetween } from '../time';
import { occurrences } from './recurrence';
import { type Schedule, nextDateOf } from './schedule';

/** A scheduled entry on its day (Flow 4 state diagram): later, today, or a day that passed. */
export type DueState = 'scheduled' | 'due' | 'overdue';

export function dueState(day: LocalDate, today: LocalDate): DueState {
  return day > today ? 'scheduled' : day === today ? 'due' : 'overdue';
}

/** Days until a scheduled day (in 5 days) or since an overdue one (3 days), always ≥ 0. */
export function daysAway(day: LocalDate, today: LocalDate): number {
  return Math.abs(daysBetween(today, day));
}

/** The date a confirm saves: the scheduled day, or today when confirming early (Flow 4 B). */
export function confirmDate(day: LocalDate, today: LocalDate): LocalDate {
  return day > today ? today : day;
}

type Occurrence = {
  readonly id: string;
  readonly occurredOn: LocalDate;
  readonly status: TransactionStatus;
};

/** Where a series stands from one occurrence (Keep repeating · 5 of 12 left · Next 15 Nov). */
export type SeriesProgress = {
  /** Occurrences still to come after this one; null = no end date. */
  readonly left: number | null;
  /** How many the series has in all; null = no end date. */
  readonly total: number | null;
  /** The next one still scheduled after this one, if any. */
  readonly next: LocalDate | null;
};

/**
 * Counts what's still ahead of `currentId` (null: of the whole series, for the Recurring list): scheduled occurrences after it plus those not created
 * yet. Confirmed and skipped ones are used up (Flow 4 rules: Skip consumes the occurrence).
 */
export function seriesProgress(
  schedule: Schedule,
  occurrencesOfSeries: readonly Occurrence[],
  currentId: string | null,
): SeriesProgress {
  const current = occurrencesOfSeries.find((o) => o.id === currentId);
  const ahead = occurrencesOfSeries
    .filter(
      (o) =>
        o.id !== currentId &&
        o.status === 'scheduled' &&
        (!current || o.occurredOn >= current.occurredOn),
    )
    .map((o) => o.occurredOn)
    .sort();
  const open = schedule.end.kind === 'never' && schedule.nextIndex !== null;
  const uncreated =
    schedule.nextIndex === null || open
      ? []
      : occurrences(schedule.startOn, schedule.recurrence, schedule.end, {
          fromIndex: schedule.nextIndex,
          limit: Number.MAX_SAFE_INTEGER,
        });
  const total =
    schedule.end.kind === 'never'
      ? null
      : occurrences(schedule.startOn, schedule.recurrence, schedule.end, {
          limit: Number.MAX_SAFE_INTEGER,
        }).length;
  return {
    left: open ? null : ahead.length + uncreated.length,
    total: open ? null : total,
    next: ahead[0] ?? uncreated[0]?.date ?? (open ? nextDateOf(schedule) : null),
  };
}
