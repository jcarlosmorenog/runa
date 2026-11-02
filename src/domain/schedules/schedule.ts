import type { LedgerChange } from '../ledger/ledger-change';
import type { LocalDate } from '../time';
import { type Recurrence, type SeriesEnd, occurrence } from './recurrence';

/** What each occurrence records: the entry or move, as typed when the series was made. */
export type ScheduleTemplate = {
  readonly change: LedgerChange;
  readonly description: string;
};

/**
 * A repeating entry (Flow 4). Its occurrences are created ahead of time as scheduled transactions
 * (`scheduleId` set); `nextIndex` is the first one not created yet.
 */
export type Schedule = {
  readonly id: string;
  readonly recurrence: Recurrence;
  /** The first occurrence's day; monthly series keep its day of the month. */
  readonly startOn: LocalDate;
  readonly end: SeriesEnd;
  /** Bills like electricity: the amount is typed at confirm. */
  readonly amountVaries: boolean;
  readonly template: ScheduleTemplate;
  /** null once every occurrence exists (or the series was ended). */
  readonly nextIndex: number | null;
  /** Loan-owned series (Flow 5 E): read-only in Recurring. */
  readonly loanAccountId: string | null;
};

/** The date of the next occurrence not created yet, if any. */
export function nextDateOf(schedule: Schedule): LocalDate | null {
  return schedule.nextIndex === null
    ? null
    : occurrence(schedule.startOn, schedule.recurrence, schedule.nextIndex);
}
