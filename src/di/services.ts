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
import {
  type AccountEdit,
  adjustBalance,
  archiveAccount,
  createAccount,
  deleteAccount,
  moveAccount,
  setStatementAmount,
  unarchiveAccount,
  updateAccount,
} from '@/application/accounts';
import {
  type ConfirmInput,
  type OccurrenceReceipt,
  type RecordSeriesInput,
  type RecordedSeries,
  confirmOccurrence,
  deleteSeries,
  extendSeries,
  recordSeries,
  skipOccurrence,
  undoOccurrence,
} from '@/application/schedules';
import { finishSetup, leaveSetup, saveSetupProgress } from '@/application/setup';
import type { AccountDraft } from '@/domain/accounts';
import type { Category, SeedLanguage } from '@/domain/categories';
import type { Transaction } from '@/domain/ledger';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
  LedgerQueries,
  LocalCalendar,
  ScheduleReader,
  ScheduleWriter,
  SettingsReader,
  SettingsWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { SetupProgress } from '@/domain/setup';
import type { LocalDate } from '@/domain/time';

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
  updateAccount(id: string, edit: AccountEdit): Promise<void>;
  /** The adjustment recorded, or null when nothing changed. Undo = deleteEntry. */
  adjustBalance(id: string, realBalance: Money): Promise<Transaction | null>;
  archiveAccount(id: string): Promise<void>;
  unarchiveAccount(id: string): Promise<void>;
  deleteAccount(id: string): Promise<void>;
  moveAccount(id: string, toIndex: number): Promise<void>;
  /** null goes back to the calculated To pay. */
  setStatementAmount(id: string, closedOn: LocalDate, amount: Money | null): Promise<void>;
  saveSetupProgress(progress: SetupProgress): Promise<void>;
  finishSetup(progress: SetupProgress, language: SeedLanguage): Promise<void>;
  leaveSetup(): Promise<void>;
  /** Development builds only: skips setup with the mocks' sample accounts. */
  loadSampleData?: () => Promise<void>;
  recordEntry(input: RecordEntryInput): Promise<Transaction>;
  recordTransfer(input: RecordTransferInput): Promise<Transaction>;
  /** Flow 4 D: a repeating entry or move. */
  recordSeries(input: RecordSeriesInput): Promise<RecordedSeries>;
  /** Creates open-ended series' occurrences up to a year ahead. */
  extendSeries(): Promise<number>;
  /** Undo of recordSeries: the series and all its occurrences. */
  deleteSeries(scheduleId: string): Promise<void>;
  /** Flow 4 B: a scheduled entry becomes real. Undo = undoOccurrence. */
  confirmOccurrence(input: ConfirmInput): Promise<OccurrenceReceipt>;
  /** Skip once: never posted; the series carries on. */
  skipOccurrence(id: string): Promise<OccurrenceReceipt>;
  undoOccurrence(receipt: OccurrenceReceipt): Promise<void>;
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
  schedules: ScheduleReader & ScheduleWriter;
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
    updateAccount: (id, edit) => updateAccount({ ...repos, ids, calendar }, id, edit),
    adjustBalance: (id, real) => adjustBalance({ ...repos, ids, calendar }, id, real),
    archiveAccount: (id) => archiveAccount({ ...repos, ids, calendar }, id),
    unarchiveAccount: (id) => unarchiveAccount({ ...repos, ids, calendar }, id),
    deleteAccount: (id) => deleteAccount({ ...repos, ids, calendar }, id),
    moveAccount: (id, toIndex) => moveAccount(repos, id, toIndex),
    setStatementAmount: (id, closedOn, amount) => setStatementAmount(repos, id, closedOn, amount),
    saveSetupProgress: (progress) => saveSetupProgress(repos, progress),
    finishSetup: (progress, language) =>
      finishSetup({ ...repos, ids, calendar }, progress, language),
    leaveSetup: () => leaveSetup({ ...repos, calendar }),
    recordEntry: (input) => recordEntry({ ...repos, ids, calendar }, input),
    recordTransfer: (input) => recordTransfer({ ...repos, ids, calendar }, input),
    recordSeries: (input) => recordSeries({ ...repos, ids, calendar }, input),
    extendSeries: () => extendSeries({ ...repos, ids, calendar }),
    deleteSeries: (scheduleId) => deleteSeries(repos, scheduleId),
    confirmOccurrence: (input) => confirmOccurrence({ ...repos, calendar }, input),
    skipOccurrence: (id) => skipOccurrence({ ...repos, calendar }, id),
    undoOccurrence: (receipt) => undoOccurrence({ ...repos, calendar }, receipt),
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
