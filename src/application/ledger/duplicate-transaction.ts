import { DomainError } from '@/domain/errors';
import type { Transaction } from '@/domain/ledger';
import type {
  IdGenerator,
  LocalCalendar,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';

export type DuplicateTransactionDeps = {
  transactions: TransactionReader & TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Long press → Duplicate to today (Flow 2 C): same postings and words, today, now, cleared. */
export async function duplicateTransaction(
  { transactions, ids, calendar }: DuplicateTransactionDeps,
  id: string,
): Promise<Transaction> {
  const original = await transactions.getTransaction(id);
  if (!original) throw new DomainError('unknown_transaction', `No transaction ${id}`);
  const today = calendar.today();
  return transactions.saveTransaction({
    ...original,
    id: ids.next(),
    seq: null,
    occurredOn: today,
    occurredAt: calendar.atCurrentTime(today),
    timeZone: calendar.timeZone(),
    status: 'cleared',
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
}
