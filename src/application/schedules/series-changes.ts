import type { LedgerChange, Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  ScheduleReader,
  ScheduleWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { Schedule } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';

import { draftFor } from '../ledger/drafts';

export type SeriesChangeDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  schedules: ScheduleReader & ScheduleWriter;
};

/** What a change to a series touched, so Undo can put it back. */
export type SeriesUndo = {
  readonly schedule: Schedule;
  readonly removedIds: readonly string[];
  readonly originals: readonly Transaction[];
};

/** Scheduled occurrences on or after `from`, oldest first, leaving out `exceptId`. */
export async function scheduledFrom(
  deps: SeriesChangeDeps,
  scheduleId: string,
  from: LocalDate,
  exceptId?: string,
): Promise<Transaction[]> {
  return (await deps.transactions.seriesTransactions(scheduleId)).filter(
    (t) => t.id !== exceptId && t.status === 'scheduled' && t.occurredOn >= from,
  );
}

/** No more from `from` on: those still scheduled are removed and none are created. */
export async function endFrom(
  deps: SeriesChangeDeps,
  scheduleId: string,
  from: LocalDate,
  exceptId?: string,
): Promise<SeriesUndo | null> {
  const schedule = await deps.schedules.getSchedule(scheduleId);
  if (!schedule) return null;
  const later = await scheduledFrom(deps, scheduleId, from, exceptId);
  for (const t of later) await deps.transactions.deleteTransaction(t.id);
  await deps.schedules.saveSchedule({ ...schedule, nextIndex: null });
  return { schedule, removedIds: later.map((t) => t.id), originals: [] };
}

/**
 * This and future (Flow 4 C, F): the series records `change` from now on, and the occurrences
 * still scheduled from `from` are rebuilt with it on their own days. Confirmed ones never change.
 */
export async function rewriteFrom(
  deps: SeriesChangeDeps,
  scheduleId: string,
  from: LocalDate,
  { change, description }: { change: LedgerChange; description: string },
  exceptId?: string,
): Promise<SeriesUndo | null> {
  const schedule = await deps.schedules.getSchedule(scheduleId);
  if (!schedule) return null;
  const { draft, labelCategoryId } = await draftFor(deps, change);
  const later = await scheduledFrom(deps, scheduleId, from, exceptId);
  const text = description.trim();
  await deps.schedules.saveSchedule({ ...schedule, template: { change, description: text } });
  for (const t of later) {
    await deps.transactions.saveTransaction({ ...t, ...draft, labelCategoryId, description: text });
  }
  return { schedule, removedIds: [], originals: later };
}

/** Undo of any of the above. */
export async function restoreSeries(deps: SeriesChangeDeps, undo: SeriesUndo): Promise<void> {
  for (const id of undo.removedIds) await deps.transactions.restoreTransaction(id);
  for (const t of undo.originals) await deps.transactions.saveTransaction(t);
  await deps.schedules.saveSchedule(undo.schedule);
}
