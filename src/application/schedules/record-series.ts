import type { LedgerChange, Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  ScheduleReader,
  ScheduleWriter,
  TransactionWriter,
} from '@/domain/ports';
import {
  type Recurrence,
  type Schedule,
  type SeriesEnd,
  assertRecurrence,
  occurrences,
} from '@/domain/schedules';
import { type LocalDate, addDays } from '@/domain/time';

import { draftFor } from '../ledger/drafts';

/** How far ahead open-ended series are created (Flow 4 E: browsing ahead shows them). */
export const HORIZON_DAYS = 366;

export type SeriesDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionWriter;
  schedules: ScheduleReader & ScheduleWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Flow 4 D: how often, until when, and whether the amount is typed at confirm. */
export type Repeat = {
  recurrence: Recurrence;
  end: SeriesEnd;
  amountVaries: boolean;
};

export type RecordSeriesInput = {
  change: LedgerChange;
  description: string;
  /** The day in the date navigator: the first occurrence. */
  day: LocalDate;
  repeat: Repeat;
};

export type RecordedSeries = {
  schedule: Schedule;
  /** The first occurrence, added now when it falls today or earlier. */
  posted: Transaction | null;
  /** How many occurrences wait as Scheduled. */
  scheduled: number;
};

/**
 * Creates a series: the first occurrence is added now when its day is today or earlier, every
 * later one (up to a year ahead for open-ended series) is saved as Scheduled to confirm on its day.
 */
export async function recordSeries(
  deps: SeriesDeps,
  { change, description, day, repeat }: RecordSeriesInput,
): Promise<RecordedSeries> {
  assertRecurrence(repeat.recurrence, repeat.end);
  await draftFor(deps, change);
  const schedule: Schedule = {
    id: deps.ids.next(),
    recurrence: repeat.recurrence,
    startOn: day,
    end: repeat.end,
    amountVaries: repeat.amountVaries,
    template: { change, description: description.trim() },
    nextIndex: 0,
    loanAccountId: null,
  };
  const { saved, schedule: next } = await materialize(deps, schedule);
  const posted = saved.find((t) => t.status !== 'scheduled') ?? null;
  return { schedule: next, posted, scheduled: saved.length - (posted ? 1 : 0) };
}

/** Tops up open-ended series to a year ahead (run at start and after confirming). */
export async function extendSeries(deps: SeriesDeps): Promise<number> {
  let created = 0;
  for (const schedule of await deps.schedules.listSchedules()) {
    if (schedule.nextIndex === null) continue;
    created += (await materialize(deps, schedule)).saved.length;
  }
  return created;
}

/**
 * Creates the occurrences from `nextIndex` up to the horizon and saves where the series is up to.
 * `postFirst`: a new series adds its first one now when it's due; a re-planned one doesn't.
 */
export async function materialize(deps: SeriesDeps, schedule: Schedule, { postFirst = true } = {}) {
  const today = deps.calendar.today();
  const through = addDays(today, HORIZON_DAYS);
  const due = occurrences(schedule.startOn, schedule.recurrence, schedule.end, {
    fromIndex: schedule.nextIndex ?? 0,
    through,
  });
  const { draft, labelCategoryId } = await draftFor(deps, schedule.template.change);
  // Occurrences reference the series: it exists before them.
  await deps.schedules.saveSchedule(schedule);
  const saved: Transaction[] = [];
  for (const { index, date } of due) {
    saved.push(
      await deps.transactions.saveTransaction({
        ...draft,
        id: deps.ids.next(),
        seq: null,
        occurredOn: date,
        occurredAt: deps.calendar.atCurrentTime(date),
        timeZone: deps.calendar.timeZone(),
        // Only the first one, on its day or earlier, is real now; the rest wait for Confirm.
        status: postFirst && index === 0 && date <= today ? 'cleared' : 'scheduled',
        description: schedule.template.description,
        labelCategoryId,
        source: postFirst && index === 0 ? 'manual' : 'schedule',
        scheduleId: schedule.id,
        installments: null,
      }),
    );
  }
  const last = due.at(-1)?.index ?? (schedule.nextIndex ?? 0) - 1;
  const more = occurrences(schedule.startOn, schedule.recurrence, schedule.end, {
    fromIndex: last + 1,
    limit: 1,
  });
  const next: Schedule = { ...schedule, nextIndex: more.length > 0 ? last + 1 : null };
  await deps.schedules.saveSchedule(next);
  return { saved, schedule: next };
}
