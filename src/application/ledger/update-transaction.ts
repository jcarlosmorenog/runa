import { DomainError } from '@/domain/errors';
import type { Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  LocalCalendar,
  TimeOfDay,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { type LedgerChange, draftFor } from './drafts';

export type UpdateTransactionDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  calendar: LocalCalendar;
};

/** Edit sheet (Flow 2 D, Flow 3 E): the whole entry as edited. */
export type UpdateTransactionInput = {
  id: string;
  change: LedgerChange;
  description: string;
  day: LocalDate;
  time: TimeOfDay;
  /** Pending or Cleared; a future day is scheduled whatever this says (R4). */
  status: 'pending' | 'cleared';
};

/**
 * Saves an edit: postings rebuilt like a new entry, same id and TXN number. Switching type
 * (Expense → Transfer) is just a different change (Flow 3 E).
 */
export async function updateTransaction(
  deps: UpdateTransactionDeps,
  { id, change, description, day, time, status }: UpdateTransactionInput,
): Promise<Transaction> {
  const existing = await deps.transactions.getTransaction(id);
  if (!existing) throw new DomainError('unknown_transaction', `No transaction ${id}`);
  const { draft, labelCategoryId } = await draftFor(deps, change);
  return deps.transactions.saveTransaction({
    ...existing,
    ...draft,
    occurredOn: day,
    occurredAt: deps.calendar.instantAt(day, time),
    timeZone: deps.calendar.timeZone(),
    status: day > deps.calendar.today() ? 'scheduled' : status,
    description: description.trim(),
    labelCategoryId,
    // MSI stays with an expense on the same card; any other change drops it.
    installments:
      change.kind === 'expense' &&
      existing.postings.some((p) => p.ref.type === 'account' && p.ref.id === change.accountId)
        ? existing.installments
        : null,
  });
}
