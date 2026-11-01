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
import { createAccount } from '@/application/accounts';
import { finishSetup, leaveSetup, saveSetupProgress } from '@/application/setup';
import type { AccountDraft } from '@/domain/accounts';
import type { Category, SeedLanguage } from '@/domain/categories';
import type { Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
  LedgerQueries,
  LocalCalendar,
  SettingsReader,
  SettingsWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { SetupProgress } from '@/domain/setup';

/** What features may use: ports and bound use cases, never adapters (Build plan §3, D). */
export type Services = {
  readonly ledger: LedgerQueries;
  readonly accounts: AccountReader;
  readonly categories: CategoryReader;
  readonly settings: SettingsReader;
  readonly calendar: LocalCalendar;
  /** A client-generated UUIDv7, for drafts that must keep their id until saved (setup accounts). */
  newId(): string;
  createAccount(draft: AccountDraft): Promise<void>;
  saveSetupProgress(progress: SetupProgress): Promise<void>;
  finishSetup(progress: SetupProgress, language: SeedLanguage): Promise<void>;
  leaveSetup(): Promise<void>;
  /** Development builds only: skips setup with the mocks' sample accounts. */
  loadSampleData?: () => Promise<void>;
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
  settings: SettingsReader & SettingsWriter;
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
    settings: repos.settings,
    calendar,
    newId: () => ids.next(),
    createAccount: (draft) => createAccount({ ...repos, calendar }, draft),
    saveSetupProgress: (progress) => saveSetupProgress(repos, progress),
    finishSetup: (progress, language) =>
      finishSetup({ ...repos, ids, calendar }, progress, language),
    leaveSetup: () => leaveSetup({ ...repos, calendar }),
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
