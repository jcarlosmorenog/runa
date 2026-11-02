import { DomainError } from '@/domain/errors';
import { type LedgerChange, type Transaction, changeOf } from '@/domain/ledger';
import type { LoanSplit } from '@/domain/finance';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  ScheduleReader,
  ScheduleWriter,
  TimeOfDay,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import { confirmDate, nextDateOf } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';

import { draftFor } from '../ledger/drafts';
import { replanAfter } from '../loans/loan-payments';
import {
  type SeriesUndo,
  endFrom,
  restoreSeries,
  rewriteFrom,
  scheduledFrom,
} from './series-changes';

export type OccurrenceDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  schedules: ScheduleReader & ScheduleWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

export type ConfirmInput = {
  id: string;
  /** Typed at confirm: a varying amount or a card payment's chosen amount. Default: as scheduled. */
  amount?: Money;
  /** Exchanges: You receive, only known now (Flow 4 B). */
  received?: Money;
  /** Loan payments: the split as on the bank statement (S10). */
  split?: LoanSplit;
  /** Edit & confirm (Flow 4 C): the whole entry as edited; replaces amount and received. */
  edited?: {
    change: LedgerChange;
    description: string;
    day: LocalDate;
    time: TimeOfDay;
    /** Also update future ones: the series records this from now on. */
    updateFuture: boolean;
  };
  /** Keep repeating off: the series ends after this one. */
  endSeries?: boolean;
};

/** What a confirm or skip changed, so Undo can put it back. */
export type OccurrenceReceipt = {
  readonly transaction: Transaction;
  readonly original: Transaction;
  /** The series as it was, when Keep repeating was turned off or future ones were updated. */
  readonly series: SeriesUndo | null;
  /** The series' next scheduled day (Skipped · next on 15 Nov). */
  readonly next: LocalDate | null;
};

/**
 * Flow 4 B Confirm: the scheduled entry becomes real on its day (today when confirming early), so
 * it now counts in balances and the Net balance. Accounts and categories are checked again.
 */
export async function confirmOccurrence(
  deps: OccurrenceDeps,
  { id, amount, received, split, edited, endSeries = false }: ConfirmInput,
): Promise<OccurrenceReceipt> {
  const original = await scheduledTransaction(deps, id);
  const change = edited?.change ?? withAmounts(original, { amount, received, split });
  const { draft, labelCategoryId } = await draftFor(deps, change);
  const today = deps.calendar.today();
  // Never a future day: a real entry can't be in the future (R4).
  const day = confirmDate(edited?.day ?? original.occurredOn, today);
  const transaction = await deps.transactions.saveTransaction({
    ...original,
    ...draft,
    labelCategoryId,
    description: edited ? edited.description.trim() : original.description,
    occurredOn: day,
    occurredAt: edited
      ? deps.calendar.instantAt(day, edited.time)
      : day === original.occurredOn
        ? original.occurredAt
        : deps.calendar.atCurrentTime(day),
    status: 'cleared',
  });
  const scheduleId = original.scheduleId;
  const series = !scheduleId
    ? null
    : endSeries
      ? await endFrom(deps, scheduleId, original.occurredOn, id)
      : edited?.updateFuture
        ? await rewriteFrom(deps, scheduleId, original.occurredOn, edited, id)
        : null;
  await replanLoan(deps, original);
  return {
    transaction,
    original,
    series,
    next: endSeries ? null : await nextAfter(deps, original),
  };
}

/** A loan payment changes what is owed: the loan's later payments recalculate (Flow 5 rules). */
const replanLoan = replanAfter;

/** Skip once: this occurrence is never posted; a series carries on with the next one. */
export async function skipOccurrence(deps: OccurrenceDeps, id: string): Promise<OccurrenceReceipt> {
  const original = await scheduledTransaction(deps, id);
  const transaction = await deps.transactions.saveTransaction({ ...original, status: 'void' });
  await replanLoan(deps, original);
  return { transaction, original, series: null, next: await nextAfter(deps, original) };
}

/** Undo of a confirm or skip: back to scheduled, and the series as it was. */
export async function undoOccurrence(
  deps: OccurrenceDeps,
  receipt: OccurrenceReceipt,
): Promise<void> {
  await deps.transactions.saveTransaction(receipt.original);
  if (receipt.series) await restoreSeries(deps, receipt.series);
  await replanLoan(deps, receipt.original);
}

/** The scheduled entry as typed, with the amounts given at confirm. */
function withAmounts(
  original: Transaction,
  { amount, received, split }: Pick<ConfirmInput, 'amount' | 'received' | 'split'>,
): LedgerChange {
  const scheduled = changeOf(original);
  if (!scheduled) throw new DomainError('not_scheduled', `${original.kind} can't be confirmed`);
  if (scheduled.kind === 'loan_payment') return { ...scheduled, ...split };
  const toReceive = scheduled.kind === 'transfer' ? (received ?? scheduled.received) : undefined;
  return {
    ...scheduled,
    amount: amount ?? scheduled.amount,
    ...(toReceive && { received: toReceive }),
  };
}

async function scheduledTransaction(deps: OccurrenceDeps, id: string): Promise<Transaction> {
  const transaction = await deps.transactions.getTransaction(id);
  if (!transaction) throw new DomainError('unknown_transaction', `No transaction ${id}`);
  if (transaction.status !== 'scheduled') {
    throw new DomainError('not_scheduled', `Transaction ${id} is already ${transaction.status}`);
  }
  return transaction;
}

async function nextAfter(deps: OccurrenceDeps, current: Transaction): Promise<LocalDate | null> {
  if (!current.scheduleId) return null;
  const [later] = await scheduledFrom(deps, current.scheduleId, current.occurredOn, current.id);
  if (later) return later.occurredOn;
  const schedule = await deps.schedules.getSchedule(current.scheduleId);
  return schedule ? nextDateOf(schedule) : null;
}
