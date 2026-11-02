import type { ScheduleWriter, TransactionReader, TransactionWriter } from '@/domain/ports';

export type DeleteSeriesDeps = {
  schedules: ScheduleWriter;
  transactions: TransactionReader & TransactionWriter;
};

/** Removes a series and every occurrence it created (Undo right after adding it). */
export async function deleteSeries(deps: DeleteSeriesDeps, scheduleId: string): Promise<void> {
  for (const occurrence of await deps.transactions.seriesTransactions(scheduleId)) {
    await deps.transactions.deleteTransaction(occurrence.id);
  }
  await deps.schedules.deleteSchedule(scheduleId);
}
