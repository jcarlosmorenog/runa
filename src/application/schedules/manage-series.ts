import type { Transaction } from '@/domain/ledger';
import type { LocalCalendar } from '@/domain/ports';
import { type Schedule, type SeriesEnd, nextDateOf } from '@/domain/schedules';
import { type LocalDate, addDays } from '@/domain/time';

import {
  type UpdateTransactionDeps,
  type UpdateTransactionInput,
  updateTransaction,
} from '../ledger/update-transaction';
import { type Repeat, type SeriesDeps, materialize } from './record-series';
import {
  type SeriesChangeDeps,
  type SeriesUndo,
  endFrom,
  rewriteFrom,
  scheduledFrom,
} from './series-changes';

export type ManageSeriesDeps = SeriesDeps & SeriesChangeDeps & { calendar: LocalCalendar };

/**
 * End series (Flow 4 F): nothing more after today. Due and overdue ones stay to confirm; the
 * history stays. Undo = restoreSeries.
 */
export async function endSeries(
  deps: ManageSeriesDeps,
  scheduleId: string,
): Promise<SeriesUndo | null> {
  return endFrom(deps, scheduleId, addDays(deps.calendar.today(), 1));
}

/**
 * Swipe ← on a scheduled occurrence, Delete this and future (Flow 4 E): it and every later one
 * still scheduled go, and none are created. Undo = restoreSeries.
 */
export async function deleteThisAndFuture(
  deps: ManageSeriesDeps,
  transactionId: string,
): Promise<SeriesUndo | null> {
  const occurrence = await deps.transactions.getTransaction(transactionId);
  if (!occurrence?.scheduleId) return null;
  return endFrom(deps, occurrence.scheduleId, occurrence.occurredOn);
}

/**
 * Delete series (Flow 4 F): "Delete future entries? Confirmed ones stay in your ledger." Every
 * occurrence not posted (scheduled or skipped) goes, and the series with it.
 */
export async function deleteFutureOfSeries(
  deps: ManageSeriesDeps,
  scheduleId: string,
): Promise<void> {
  for (const t of await deps.transactions.seriesTransactions(scheduleId)) {
    if (t.status === 'scheduled' || t.status === 'void') {
      await deps.transactions.deleteTransaction(t.id);
    }
  }
  await deps.schedules.deleteSchedule(scheduleId);
}

/**
 * Editing one occurrence, "This and future" (Flow 2 D dialog): it is saved as edited, and the
 * series records the same from now on. Undo = restoreSeries (and the entry's own Undo).
 */
export async function editThisAndFuture(
  deps: ManageSeriesDeps & UpdateTransactionDeps,
  input: UpdateTransactionInput,
): Promise<{ transaction: Transaction; series: SeriesUndo | null }> {
  const before = await deps.transactions.getTransaction(input.id);
  const transaction = await updateTransaction(deps, input);
  const series = before?.scheduleId
    ? await rewriteFrom(deps, before.scheduleId, before.occurredOn, input, input.id)
    : null;
  return { transaction, series };
}

/** Where Edit series starts from: the next occurrence still scheduled, or the next one to create. */
export async function seriesEditFrom(
  deps: ManageSeriesDeps,
  schedule: Schedule,
): Promise<LocalDate | null> {
  const first = (await deps.transactions.seriesTransactions(schedule.id)).find(
    (t) => t.status === 'scheduled',
  );
  return first?.occurredOn ?? nextDateOf(schedule);
}

/** The end as the Repeat editor shows it when editing: after N times counts from `from`. */
export function remainingEnd(
  schedule: Schedule,
  occurrences: readonly { occurredOn: LocalDate }[],
  from: LocalDate,
): SeriesEnd {
  if (schedule.end.kind !== 'after') return schedule.end;
  const used = occurrences.filter((o) => o.occurredOn < from).length;
  return { kind: 'after', times: Math.max(1, schedule.end.times - used) };
}

export type UpdateSeriesInput = Pick<Schedule['template'], 'change' | 'description'> & {
  scheduleId: string;
  repeat: Repeat;
};

/**
 * Edit series (Flow 4 F): applies to the next one onwards; confirmed ones never change. The same
 * cadence rebuilds what's scheduled; a new cadence plans the series again from the next one.
 */
export async function updateSeries(
  deps: ManageSeriesDeps,
  { scheduleId, change, description, repeat }: UpdateSeriesInput,
): Promise<void> {
  const schedule = await deps.schedules.getSchedule(scheduleId);
  if (!schedule) return;
  const from = await seriesEditFrom(deps, schedule);
  if (!from) return;
  const occurrences = await deps.transactions.seriesTransactions(scheduleId);
  const sameCadence =
    JSON.stringify(repeat.recurrence) === JSON.stringify(schedule.recurrence) &&
    JSON.stringify(repeat.end) === JSON.stringify(remainingEnd(schedule, occurrences, from)) &&
    repeat.amountVaries === schedule.amountVaries;
  if (sameCadence) {
    await rewriteFrom(deps, scheduleId, from, { change, description });
    return;
  }
  for (const t of await scheduledFrom(deps, scheduleId, from)) {
    await deps.transactions.deleteTransaction(t.id);
  }
  await materialize(
    deps,
    {
      ...schedule,
      recurrence: repeat.recurrence,
      end: repeat.end,
      amountVaries: repeat.amountVaries,
      startOn: from,
      nextIndex: 0,
      template: { change, description: description.trim() },
    },
    { postFirst: false },
  );
}
