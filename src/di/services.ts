import {
  type RecordEntryInput,
  type RecordTransferInput,
  type UpdateTransactionInput,
  deleteEntry,
  duplicateTransaction,
  recordEntry,
  recordTransfer,
  restoreEntry,
  updateTransaction,
} from '@/application/ledger';
import type { Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
  LedgerQueries,
  LocalCalendar,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';

/** What features may use: ports and bound use cases, never adapters (Build plan §3, D). */
export type Services = {
  readonly ledger: LedgerQueries;
  readonly accounts: AccountReader;
  readonly categories: CategoryReader;
  readonly calendar: LocalCalendar;
  recordEntry(input: RecordEntryInput): Promise<Transaction>;
  recordTransfer(input: RecordTransferInput): Promise<Transaction>;
  updateTransaction(input: UpdateTransactionInput): Promise<Transaction>;
  duplicateTransaction(id: string): Promise<Transaction>;
  deleteEntry(id: string): Promise<void>;
  restoreEntry(id: string): Promise<void>;
};

export type Repositories = {
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader & CategoryWriter;
  transactions: TransactionReader & TransactionWriter;
  ledger: LedgerQueries;
};

/** Binds use cases to repositories. Shared by the app and by feature tests (on a test DB). */
export function bindServices(
  repos: Repositories,
  { ids, calendar }: { ids: IdGenerator; calendar: LocalCalendar },
): Services {
  return {
    ledger: repos.ledger,
    accounts: repos.accounts,
    categories: repos.categories,
    calendar,
    recordEntry: (input) => recordEntry({ ...repos, ids, calendar }, input),
    recordTransfer: (input) => recordTransfer({ ...repos, ids, calendar }, input),
    updateTransaction: (input) => updateTransaction({ ...repos, calendar }, input),
    duplicateTransaction: (id) => duplicateTransaction({ ...repos, ids, calendar }, id),
    deleteEntry: (id) => deleteEntry(repos, id),
    restoreEntry: (id) => restoreEntry(repos, id),
  };
}
