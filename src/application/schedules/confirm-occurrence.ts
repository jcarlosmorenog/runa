import { DomainError } from '@/domain/errors';
import { type LedgerChange, type Transaction, changeOf } from '@/domain/ledger';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  LocalCalendar,
  ScheduleReader,
  ScheduleWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import { type Schedule, confirmDate, nextDateOf } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';

import { draftFor } from '../ledger/drafts';

export type OccurrenceDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  schedules: ScheduleReader & ScheduleWriter;
  calendar: LocalCalendar;
};

export type ConfirmInput = {
  id: string;
  /** Typed at confirm: a varying amount or a card payment's chosen amount. Default: as scheduled. */
  amount?: Money;
  /** Exchanges: You receive, only known now (Flow 4 B). */
  received?: Money;
  /** Keep repeating off: the series ends after this one. */
  endSeries?: boolean;
};

/** What a confirm or skip changed, so Undo can put it back. */
export type OccurrenceReceipt = {
  readonly transaction: Transaction;
  readonly original: Transaction;
  /** Set when Keep repeating was turned off: the series as it was and the occurrences removed. */
  readonly ended: { readonly schedule: Schedule; readonly removedIds: readonly string[] } | null;
  /** The series' next scheduled day (Skipped · next on 15 Nov). */
  readonly next: LocalDate | null;
};

/**
 * Flow 4 B Confirm: the scheduled entry becomes real on its day (today when confirming early), so
 * it now counts in balances and the Net balance. Accounts and categories are checked again.
 */
export async function confirmOccurrence(
  deps: OccurrenceDeps,
  { id, amount, received, endSeries = false }: ConfirmInput,
): Promise<OccurrenceReceipt> {
  const original = await scheduledTransaction(deps, id);
  const scheduled = changeOf(original);
  if (!scheduled) throw new DomainError('not_scheduled', `${original.kind} can't be confirmed`);
  const toReceive = scheduled.kind === 'transfer' ? (received ?? scheduled.received) : undefined;
  const change: LedgerChange = {
    ...scheduled,
    amount: amount ?? scheduled.amount,
    ...(toReceive && { received: toReceive }),
  };
  const { draft, labelCategoryId } = await draftFor(deps, change);
  const day = confirmDate(original.occurredOn, deps.calendar.today());
  const transaction = await deps.transactions.saveTransaction({
    ...original,
    ...draft,
    labelCategoryId,
    occurredOn: day,
    occurredAt:
      day === original.occurredOn ? original.occurredAt : deps.calendar.atCurrentTime(day),
    status: 'cleared',
  });
  const ended = endSeries && original.scheduleId ? await endAfter(deps, original) : null;
  return { transaction, original, ended, next: ended ? null : await nextAfter(deps, original) };
}

/** Skip once: this occurrence is never posted; a series carries on with the next one. */
export async function skipOccurrence(deps: OccurrenceDeps, id: string): Promise<OccurrenceReceipt> {
  const original = await scheduledTransaction(deps, id);
  const transaction = await deps.transactions.saveTransaction({ ...original, status: 'void' });
  return { transaction, original, ended: null, next: await nextAfter(deps, original) };
}

/** Undo of a confirm or skip: back to scheduled, and an ended series gets its occurrences back. */
export async function undoOccurrence(
  deps: OccurrenceDeps,
  receipt: OccurrenceReceipt,
): Promise<void> {
  await deps.transactions.saveTransaction(receipt.original);
  if (!receipt.ended) return;
  for (const id of receipt.ended.removedIds) await deps.transactions.restoreTransaction(id);
  await deps.schedules.saveSchedule(receipt.ended.schedule);
}

async function scheduledTransaction(deps: OccurrenceDeps, id: string): Promise<Transaction> {
  const transaction = await deps.transactions.getTransaction(id);
  if (!transaction) throw new DomainError('unknown_transaction', `No transaction ${id}`);
  if (transaction.status !== 'scheduled') {
    throw new DomainError('not_scheduled', `Transaction ${id} is already ${transaction.status}`);
  }
  return transaction;
}

/** Scheduled occurrences after `current`, oldest first. */
async function laterOccurrences(deps: OccurrenceDeps, current: Transaction) {
  if (!current.scheduleId) return [];
  return (await deps.transactions.seriesTransactions(current.scheduleId)).filter(
    (t) => t.id !== current.id && t.status === 'scheduled' && t.occurredOn >= current.occurredOn,
  );
}

async function nextAfter(deps: OccurrenceDeps, current: Transaction): Promise<LocalDate | null> {
  if (!current.scheduleId) return null;
  const later = await laterOccurrences(deps, current);
  if (later[0]) return later[0].occurredOn;
  const schedule = await deps.schedules.getSchedule(current.scheduleId);
  return schedule ? nextDateOf(schedule) : null;
}

/** No more after `current`: later occurrences are removed and none are created. */
async function endAfter(deps: OccurrenceDeps, current: Transaction) {
  const schedule = await deps.schedules.getSchedule(current.scheduleId!);
  if (!schedule) return null;
  const later = await laterOccurrences(deps, current);
  for (const t of later) await deps.transactions.deleteTransaction(t.id);
  await deps.schedules.saveSchedule({ ...schedule, nextIndex: null });
  return { schedule, removedIds: later.map((t) => t.id) };
}
