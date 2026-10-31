import {
  type RecordEntryInput,
  type RecordTransferInput,
  type UpdateTransactionInput,
  deleteEntry,
  duplicateTransaction,
  recordEntry,
  restoreEntries,
  setEntriesCategory,
  recordTransfer,
  restoreEntry,
  updateTransaction,
} from '@/application/ledger';
import {
  type CategoryDeletion,
  type CategoryInput,
  createCategory,
  deleteCategory,
  moveCategory,
  restoreCategoryDeletion,
  setCategoryHidden,
  updateCategory,
} from '@/application/categories/manage-categories';
import type { Category } from '@/domain/categories';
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
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, input: CategoryInput): Promise<Category>;
  setCategoryHidden(id: string, hidden: boolean): Promise<void>;
  deleteCategory(id: string, options?: { moveTo?: string }): Promise<CategoryDeletion>;
  restoreCategoryDeletion(deletion: CategoryDeletion): Promise<void>;
  moveCategory(id: string, toIndex: number): Promise<void>;
  setEntriesCategory(ids: readonly string[], categoryId: string): Promise<Transaction[]>;
  restoreEntries(originals: readonly Transaction[]): Promise<void>;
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
    createCategory: (input) => createCategory({ ...repos, ids }, input),
    updateCategory: (id, input) => updateCategory({ ...repos, ids }, id, input),
    setCategoryHidden: (id, hidden) => setCategoryHidden({ ...repos, ids }, id, hidden),
    deleteCategory: (id, options) => deleteCategory({ ...repos, ids }, id, options),
    restoreCategoryDeletion: (deletion) => restoreCategoryDeletion({ ...repos, ids }, deletion),
    moveCategory: (id, toIndex) => moveCategory({ ...repos, ids }, id, toIndex),
    setEntriesCategory: (entryIds, categoryId) => setEntriesCategory(repos, entryIds, categoryId),
    restoreEntries: (originals) => restoreEntries(repos, originals),
    deleteEntry: (id) => deleteEntry(repos, id),
    restoreEntry: (id) => restoreEntry(repos, id),
  };
}
