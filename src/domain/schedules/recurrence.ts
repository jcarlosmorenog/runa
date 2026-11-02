import { DomainError } from '../errors';
import { type LocalDate, addDays, clampedDay, dateParts } from '../time';

/** How often a series repeats (Flow 4 D). */
export type Recurrence =
  | { readonly frequency: 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'yearly' }
  | {
      readonly frequency: 'custom';
      readonly every: number;
      readonly unit: 'days' | 'weeks' | 'months';
    };

/** When a series stops: never, after N occurrences (counting the first), or on a date. */
export type SeriesEnd =
  | { readonly kind: 'never' }
  | { readonly kind: 'after'; readonly times: number }
  | { readonly kind: 'on'; readonly date: LocalDate };

export const MAX_TIMES = 999;

export function assertRecurrence(recurrence: Recurrence, end: SeriesEnd): void {
  if (
    recurrence.frequency === 'custom' &&
    (!Number.isInteger(recurrence.every) || recurrence.every < 1 || recurrence.every > 99)
  ) {
    throw new DomainError('invalid_repeat', 'Custom repeats are every 1 to 99 units');
  }
  if (
    end.kind === 'after' &&
    (!Number.isInteger(end.times) || end.times < 1 || end.times > MAX_TIMES)
  ) {
    throw new DomainError('invalid_repeat', `A series repeats 1 to ${MAX_TIMES} times`);
  }
}

function addMonths(anchor: LocalDate, months: number): LocalDate {
  const { year, month, day } = dateParts(anchor);
  const m = month - 1 + months;
  return clampedDay(year + Math.floor(m / 12), (m % 12) + 1, day);
}

/** The 15th and last day of each month, on or after `from` (Mexican quincena). */
function semimonthly(from: LocalDate, index: number): LocalDate {
  const { year, month, day } = dateParts(from);
  // Half-months from the start's month: even = 15th, odd = last day.
  const startHalf = day <= 15 ? 0 : 1;
  const half = startHalf + index;
  const m = month - 1 + Math.floor(half / 2);
  const y = year + Math.floor(m / 12);
  const mm = (m % 12) + 1;
  return half % 2 === 0 ? clampedDay(y, mm, 15) : clampedDay(y, mm, 31);
}

/** The k-th occurrence (0 = the first) of a series starting on `start`. */
export function occurrence(start: LocalDate, recurrence: Recurrence, k: number): LocalDate {
  switch (recurrence.frequency) {
    case 'weekly':
      return addDays(start, 7 * k);
    case 'biweekly':
      return addDays(start, 14 * k);
    case 'semimonthly':
      return semimonthly(start, k);
    case 'monthly':
      return addMonths(start, k);
    case 'yearly':
      return addMonths(start, 12 * k);
    case 'custom':
      if (recurrence.unit === 'days') return addDays(start, recurrence.every * k);
      if (recurrence.unit === 'weeks') return addDays(start, 7 * recurrence.every * k);
      return addMonths(start, recurrence.every * k);
  }
}

/**
 * Occurrence dates from index `fromIndex`, while they're on or before `through` and the series
 * hasn't ended. Months keep the start's day, or their last day when shorter (Flow 4 D).
 */
export function occurrences(
  start: LocalDate,
  recurrence: Recurrence,
  end: SeriesEnd,
  {
    fromIndex = 0,
    through,
    limit = 400,
  }: { fromIndex?: number; through?: LocalDate; limit?: number } = {},
): { index: number; date: LocalDate }[] {
  const out: { index: number; date: LocalDate }[] = [];
  for (let k = fromIndex; out.length < limit; k++) {
    if (end.kind === 'after' && k >= end.times) break;
    const date = occurrence(start, recurrence, k);
    if (end.kind === 'on' && date > end.date) break;
    if (through && date > through) break;
    out.push({ index: k, date });
  }
  return out;
}

/** Days 29–31 fall on the last day in shorter months (shown as a caption). */
export function clampsInShortMonths(start: LocalDate, recurrence: Recurrence): boolean {
  const monthly =
    recurrence.frequency === 'monthly' ||
    recurrence.frequency === 'yearly' ||
    (recurrence.frequency === 'custom' && recurrence.unit === 'months');
  return monthly && dateParts(start).day > 28;
}
