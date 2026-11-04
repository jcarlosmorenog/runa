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
  type SeriesUndo,
  type UpdateSeriesInput,
  confirmOccurrence,
  deleteFutureOfSeries,
  deleteSeries,
  deleteThisAndFuture,
  editThisAndFuture,
  endSeries,
  extendSeries,
  recordSeries,
  restoreSeries,
  skipOccurrence,
  undoOccurrence,
  updateSeries,
} from '@/application/schedules';
import {
  type ExtraPaymentInput,
  type ExtraPaymentReceipt,
  type LoanDraft,
  type LoanTermsEdit,
  createLoan,
  deleteLoan,
  recordExtraPayment,
  replanAfter,
  undoExtraPayment,
  updateLoanTerms,
} from '@/application/loans';
import {
  type AssetPurchaseDraft,
  type AssetPurchaseReceipt,
  type AssetDraft,
  type AssetEdit,
  type LendMoreInput,
  type LendingDraft,
  type RepaymentInput,
  type RevalueAssetInput,
  type SellAssetInput,
  createAsset,
  createLending,
  deletePurchase,
  lendMore,
  recordRepayment,
  recordAssetPurchase,
  revalueAsset,
  sellAsset,
  undoAssetSale,
  undoAssetPurchase,
  updateAsset,
  updatePurchase,
} from '@/application/assets';
import {
  type BuyInput,
  type InvestmentDraft,
  type InvestmentEdit,
  type RevalueInput,
  type SellInput,
  buyHolding,
  createInvestment,
  revalueInvestment,
  sellHolding,
  updateInvestment,
} from '@/application/investments';
import {
  type ExportInput,
  type ExportPreview,
  type ExportRange,
  exportData,
  exportPreview,
} from '@/application/export';
import { addManualRate, deleteManualRate } from '@/application/rates';
import {
  type ReminderCopy,
  saveReminderSettings,
  scheduleReminders,
} from '@/application/reminders';
import {
  type AuthPrompt,
  disableAppLock,
  enableAppLock,
  hideAmounts,
  setRequireAfter,
  setTheme,
  showAmounts,
} from '@/application/security';
import { finishSetup, leaveSetup, saveSetupProgress } from '@/application/setup';
import {
  type LedgerQueryApi,
  createLedgerQueryApi,
  evaluateRules,
  exportGoldenSet,
  setAiSuggestions,
  suggestCategory,
} from '@/application/ai';
import { setInsightsCurrency } from '@/application/insights/preferences';
import {
  type ThisDevice,
  checkInThisDevice,
  listDevices,
  registerThisDevice,
  signOutDevice,
} from '@/application/sync/devices';
import {
  ensureInstallId,
  restoreData,
  saveProfileName,
  verifySignIn,
} from '@/application/sync/session';
import {
  type SyncProgress,
  type SyncSummary,
  discardRejected,
  syncNow,
} from '@/application/sync/sync-now';
import type { AccountDraft } from '@/domain/accounts';
import type { CategorizationInput, LabeledEntry, Suggestion } from '@/domain/ai';
import { RuleCategorizer } from '@/infrastructure/ai/rule-categorizer';
import { RulePatternDetector } from '@/infrastructure/ai/rule-pattern-detector';
import type { Category, SeedLanguage } from '@/domain/categories';
import type { DatedRate } from '@/domain/finance';
import type { Transaction } from '@/domain/ledger';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  CorrectionLog,
  LabeledHistory,
  SendCodeResult,
  VerifyCodeResult,
  Clipboard,
  Connectivity,
  EmailAuth,
  LocalDataEraser,
  SyncInbox,
  SyncOutbox,
  SyncTransport,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  Clock,
  DeviceAuth,
  DeviceDirectory,
  DeviceAuthResult,
  FileExporter,
  FxRateReader,
  FxRateWriter,
  IdGenerator,
  LedgerQueries,
  LocalCalendar,
  Notifier,
  RateKey,
  ScheduleReader,
  ScheduleWriter,
  SettingsReader,
  SettingsWriter,
  SignedInDevice,
  TransactionReader,
  TransactionWriter,
  ThemePreference,
} from '@/domain/ports';
import type { ReminderSettings } from '@/domain/reminders';
import type { RequireAfter } from '@/domain/security';
import type { SetupProgress } from '@/domain/setup';
import type { SyncRejection } from '@/domain/sync';
import type { LocalDate } from '@/domain/time';

/** What features may use: ports and bound use cases, never adapters (Build plan §3, D). */
export type Services = {
  readonly ledger: LedgerQueries;
  readonly accounts: AccountReader;
  readonly categories: CategoryReader;
  readonly settings: SettingsReader;
  readonly calendar: LocalCalendar;
  /** Face ID / passcode prompts (App lock, Hide amounts, Export). */
  readonly deviceAuth: DeviceAuth;
  /** Local reminders: permission and taps (Flow 9 F). */
  readonly notifier: Notifier;
  /** Which server this build syncs with; 'none' = this iPhone only (no sign-in, no sync). */
  readonly backend: BackendKind;
  /** Email code sign-in (Flow 1); null without a backend. */
  readonly auth: EmailAuth | null;
  readonly connectivity: Connectivity;
  /** Flow 9 H · Copy details. */
  readonly clipboard: Clipboard;
  /** Aggregates waiting to sync, live (sync chip, Sync & backup). */
  readonly sync: Pick<SyncOutbox, 'pendingCount'>;
  /** Architecture · Sync: push then pull. Throws a SyncError; null without a backend. */
  syncNow(onProgress?: (progress: SyncProgress) => void): Promise<SyncSummary | null>;
  /** Flow 9 H · Discard change. */
  discardRejected(rejection: Pick<SyncRejection, 'entity' | 'id'>): Promise<void>;
  /** Flow 9 K: clears this iPhone and signs out (server data stays). */
  signOut(): Promise<void>;
  /** Flow 1 · 1: always moves on to Enter code (never says who is invited). */
  sendSignInCode(email: string): Promise<SendCodeResult>;
  verifySignIn(email: string, code: string): Promise<VerifyCodeResult>;
  /** Flow 1 · 3 Restoring; `restored` = data came down (returning user). */
  restoreData(onProgress?: (progress: SyncProgress) => void): Promise<{ restored: boolean }>;
  /** Flow 9 J: signed-in devices and which is this one; null without a backend. Throws a SyncError. */
  listDevices(): Promise<{ devices: readonly SignedInDevice[]; thisId: string } | null>;
  /** Flow 9 J · Sign out this device: it is cleared the next time it opens. */
  signOutDevice(id: string): Promise<void>;
  saveProfileName(name: string | null): Promise<void>;
  /** AI harness: category hints for a draft (none when AI is off). */
  suggestCategory(input: CategorizationInput): Promise<Suggestion[]>;
  setAiSuggestions(on: boolean): Promise<void>;
  /** Flow 8 E: MXN / Original, remembered. */
  setInsightsCurrency(mode: 'base' | 'original'): Promise<void>;
  /** AI harness · Ledger Query API (read-only; v2 tools). */
  readonly queryApi: LedgerQueryApi;
  /** AI harness · eval: the labeled history and the v1 rules' accuracy / top-3 on it. */
  exportGoldenSet(): Promise<{ entries: LabeledEntry[]; corrections: number }>;
  evaluateRules(): Promise<{ total: number; accuracy: number; top3: number; covered: number }>;
  /** A client-generated UUIDv7, for drafts that must keep their id until saved (setup accounts). */
  newId(): string;
  createAccount(draft: AccountDraft): Promise<void>;
  /** Flow 5 B · Loan: the loan, its terms and its scheduled payments. */
  createLoan(draft: LoanDraft): Promise<void>;
  /** S11: all of it to principal; the scheduled payments re-plan. Undo = undoExtraPayment. */
  recordExtraPayment(input: ExtraPaymentInput): Promise<ExtraPaymentReceipt>;
  undoExtraPayment(receipt: ExtraPaymentReceipt): Promise<void>;
  /** Flow 5 E · Edit terms: future payments recalculate; paid ones never change. */
  updateLoanTerms(id: string, edit: LoanTermsEdit): Promise<void>;
  /** A loan with no payments made yet, with its series. */
  deleteLoan(id: string): Promise<void>;
  /** Flow 6: the asset, its loan and scheduled payments, and the purchase entry. Undo below. */
  recordAssetPurchase(draft: AssetPurchaseDraft): Promise<AssetPurchaseReceipt>;
  undoAssetPurchase(receipt: AssetPurchaseReceipt): Promise<void>;
  /** Flow 6 H: date and description only; amounts never change here. */
  updatePurchase(id: string, edit: { occurredOn: LocalDate; description: string }): Promise<void>;
  /** Flow 6 H: the purchase with its asset and loan, while nothing happened on them. */
  deletePurchase(id: string): Promise<void>;
  /** Flow 5 B · Asset at your estimate. */
  createAsset(draft: AssetDraft): Promise<void>;
  /** Flow 5 G · Revalue; null when nothing changed. Undo = deleteEntry. */
  revalueAsset(input: RevalueAssetInput): Promise<Transaction | null>;
  /** Flow 5 G · Sell / close: the sale, the asset archived. Undo = undoAssetSale. */
  sellAsset(input: SellAssetInput): Promise<Transaction>;
  undoAssetSale(sale: { id: string; accountId: string }): Promise<void>;
  /** Flow 5 H · Edit asset or money lent (not its value). */
  updateAsset(id: string, edit: AssetEdit): Promise<void>;
  /** Flow 5 B · Money lent (Lent from an account, or an old loan). */
  createLending(draft: LendingDraft): Promise<void>;
  /** Flow 5 G · Lend more / Record repayment. Undo = deleteEntry. */
  lendMore(input: LendMoreInput): Promise<Transaction>;
  recordRepayment(input: RepaymentInput): Promise<Transaction>;
  /** Flow 5 B · Investment: holdings (+ cash) or one total value. */
  createInvestment(draft: InvestmentDraft): Promise<void>;
  /** Flow 5 F · Buy (S5). Undo = deleteEntry. */
  buyHolding(input: BuyInput): Promise<Transaction>;
  /** Flow 5 F · Sell, with the realized gain for the toast. Undo = deleteEntry. */
  sellHolding(input: SellInput): Promise<{ transaction: Transaction; realizedGain: Money }>;
  /** Flow 5 F · Revalue; null when nothing changed. Undo = deleteEntry. */
  revalueInvestment(input: RevalueInput): Promise<Transaction | null>;
  /** Flow 5 H · Edit investment: name, institution, color (currency until it has entries). */
  updateInvestment(id: string, edit: InvestmentEdit): Promise<void>;
  /** Flow 9 C: a manual rate for a day; it beats Banxico's in conversions. Undo = delete it. */
  addManualRate(rate: Omit<DatedRate, 'source'>): Promise<DatedRate>;
  deleteManualRate(key: Omit<RateKey, 'source'>): Promise<void>;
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
  /** Flow 9 D · App lock: on asks Face ID once; Require after is kept when it goes off. */
  enableAppLock(prompt: AuthPrompt): Promise<DeviceAuthResult>;
  disableAppLock(): Promise<void>;
  setRequireAfter(requireAfter: RequireAfter): Promise<void>;
  /** Flow 9 E · Hide amounts: on right away; off asks Face ID. */
  hideAmounts(): Promise<void>;
  showAmounts(prompt: AuthPrompt): Promise<DeviceAuthResult>;
  /** Flow 9 G · Theme, applied at once. */
  setTheme(theme: ThemePreference): Promise<void>;
  /** Flow 9 I · Export: Face ID, then the CSV / JSON file in the share sheet. */
  exportData(
    input: ExportInput,
    prompt: AuthPrompt,
  ): Promise<DeviceAuthResult | 'shared' | 'cancelled'>;
  exportPreview(format: ExportInput['format'], range: ExportRange): Promise<ExportPreview>;
  /** Flow 9 F: re-plans every reminder; nothing without iOS permission. */
  scheduleReminders(copy: ReminderCopy): Promise<number>;
  saveReminderSettings(settings: ReminderSettings): Promise<void>;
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
  /** Flow 4 F: no more after today. Undo = restoreSeries. */
  endSeries(scheduleId: string): Promise<SeriesUndo | null>;
  /** Flow 4 E: this scheduled occurrence and the later ones go. Undo = restoreSeries. */
  deleteThisAndFuture(transactionId: string): Promise<SeriesUndo | null>;
  /** Flow 4 F: future entries go; confirmed ones stay. */
  deleteFutureOfSeries(scheduleId: string): Promise<void>;
  /** Edit sheet, This and future: the entry as edited, and the series from now on. */
  editThisAndFuture(
    input: UpdateTransactionInput,
  ): Promise<{ transaction: Transaction; series: SeriesUndo | null }>;
  /** Flow 4 F Edit series: the next one onwards. */
  updateSeries(input: UpdateSeriesInput): Promise<void>;
  restoreSeries(undo: SeriesUndo): Promise<void>;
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

export type BackendKind = 'none' | 'demo' | 'supabase';

/** A server to sync with and its sign-in; null = this iPhone only. */
export type Backend = {
  readonly kind: Exclude<BackendKind, 'none'>;
  readonly transport: SyncTransport;
  readonly auth: EmailAuth;
  /** Flow 9 J: the signed-in devices. */
  readonly devices: DeviceDirectory;
} | null;

export type Repositories = {
  sync: SyncOutbox & SyncInbox & LocalDataEraser;
  ai: LabeledHistory & CorrectionLog;
  rates: FxRateReader & FxRateWriter;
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
  {
    ids,
    calendar,
    clock,
    deviceAuth,
    files,
    notifier,
    backend = null,
    connectivity,
    clipboard,
    installId,
    deviceName = 'iPhone',
  }: {
    ids: IdGenerator;
    calendar: LocalCalendar;
    clock: Clock;
    deviceAuth: DeviceAuth;
    files: FileExporter;
    notifier: Notifier;
    backend?: Backend;
    connectivity: Connectivity;
    clipboard: Clipboard;
    /** This install's id (made once at app start); made here when not given. */
    installId?: Promise<string>;
    /** The model shown in Devices (Flow 9 J). */
    deviceName?: string;
  },
): Services {
  const security = { settings: repos.settings, deviceAuth };
  // AI harness v1: rules over this iPhone's own history (v2 swaps in on-device models).
  const categorizer = new RuleCategorizer(repos.ai);
  const patterns = new RulePatternDetector(repos.ai);
  const golden = { history: repos.ai, corrections: repos.ai };
  const sync = backend && {
    outbox: repos.sync,
    inbox: repos.sync,
    transport: backend.transport,
    settings: repos.settings,
    clock,
  };
  let install = installId;
  const thisDevice: ThisDevice | null = backend && {
    devices: backend.devices,
    installId: () => (install ??= ensureInstallId({ settings: repos.settings, ids })),
    name: deviceName,
  };
  /** Flow 9 K: clears this iPhone and signs out (server data stays). */
  const signOutHere = async () => {
    await repos.sync.eraseAll();
    await backend?.auth.signOut();
  };
  return {
    ledger: repos.ledger,
    accounts: repos.accounts,
    categories: repos.categories,
    settings: repos.settings,
    calendar,
    deviceAuth,
    notifier,
    backend: backend?.kind ?? 'none',
    auth: backend?.auth ?? null,
    connectivity,
    clipboard,
    sync: repos.sync,
    syncNow: async (onProgress) => {
      if (!sync || !thisDevice) return null;
      // Signed out from another device (Flow 9 J): cleared before anything is pushed.
      if ((await checkInThisDevice(thisDevice)).signedOut) {
        await signOutHere();
        return null;
      }
      return syncNow(sync, onProgress);
    },
    discardRejected: (rejection) => discardRejected({ ...repos, outbox: repos.sync }, rejection),
    signOut: async () => {
      // Off the Devices list too, when the server can be reached.
      if (thisDevice) await signOutDevice(thisDevice, await thisDevice.installId()).catch(() => {});
      await signOutHere();
    },
    sendSignInCode: async (email) =>
      backend ? backend.auth.sendCode(email.trim().toLowerCase()) : 'offline',
    verifySignIn: async (email, code) => {
      if (!backend || !thisDevice) return 'offline';
      const result = await verifySignIn(
        { auth: backend.auth, settings: repos.settings },
        email,
        code,
      );
      // Listed in Devices; if this fails, the next check-in lists it.
      if (result === 'ok') await registerThisDevice(thisDevice).catch(() => {});
      return result;
    },
    restoreData: async (onProgress) => {
      if (!sync || !thisDevice) return { restored: false };
      await checkInThisDevice(thisDevice);
      return restoreData({ ...sync, accounts: repos.accounts, calendar }, onProgress);
    },
    listDevices: async () => (thisDevice ? listDevices(thisDevice) : null),
    signOutDevice: async (id) => {
      if (thisDevice) await signOutDevice(thisDevice, id);
    },
    saveProfileName: (name) => saveProfileName(repos, name),
    suggestCategory: (input) => suggestCategory({ ...repos, categorizer }, input),
    setAiSuggestions: (on) => setAiSuggestions(repos, on),
    setInsightsCurrency: (mode) => setInsightsCurrency(repos, mode),
    queryApi: createLedgerQueryApi({ ledger: repos.ledger, patterns, calendar }),
    exportGoldenSet: () => exportGoldenSet(golden),
    evaluateRules: () => evaluateRules(golden),
    newId: () => ids.next(),
    createAccount: (draft) => createAccount({ ...repos, calendar }, draft),
    createLoan: (draft) => createLoan({ ...repos, ids, calendar }, draft),
    recordExtraPayment: (input) => recordExtraPayment({ ...repos, ids, calendar }, input),
    undoExtraPayment: (receipt) => undoExtraPayment({ ...repos, ids, calendar }, receipt),
    updateLoanTerms: (id, edit) => updateLoanTerms({ ...repos, ids, calendar }, id, edit),
    deleteLoan: (id) => deleteLoan({ ...repos, ids, calendar }, id),
    recordAssetPurchase: (draft) => recordAssetPurchase({ ...repos, ids, calendar }, draft),
    undoAssetPurchase: (receipt) => undoAssetPurchase({ ...repos, ids, calendar }, receipt),
    updatePurchase: (id, edit) => updatePurchase({ ...repos, ids, calendar }, id, edit),
    deletePurchase: (id) => deletePurchase({ ...repos, ids, calendar }, id),
    createAsset: (draft) => createAsset({ ...repos, calendar }, draft),
    revalueAsset: (input) => revalueAsset({ ...repos, calendar }, input),
    sellAsset: (input) => sellAsset({ ...repos, calendar }, input),
    undoAssetSale: (sale) => undoAssetSale({ ...repos, calendar }, sale),
    updateAsset: (id, edit) => updateAsset({ ...repos, calendar }, id, edit),
    createLending: (draft) => createLending({ ...repos, calendar }, draft),
    lendMore: (input) => lendMore({ ...repos, calendar }, input),
    recordRepayment: (input) => recordRepayment({ ...repos, calendar }, input),
    createInvestment: (draft) => createInvestment({ ...repos, calendar }, draft),
    buyHolding: (input) => buyHolding({ ...repos, calendar }, input),
    sellHolding: (input) => sellHolding({ ...repos, calendar }, input),
    revalueInvestment: (input) => revalueInvestment({ ...repos, calendar }, input),
    updateInvestment: (id, edit) => updateInvestment({ ...repos, calendar }, id, edit),
    addManualRate: (rate) => addManualRate({ ...repos, calendar }, rate),
    deleteManualRate: (key) => deleteManualRate({ ...repos, calendar }, key),
    updateAccount: (id, edit) => updateAccount({ ...repos, ids, calendar }, id, edit),
    adjustBalance: (id, real) => adjustBalance({ ...repos, ids, calendar }, id, real),
    archiveAccount: (id) => archiveAccount({ ...repos, ids, calendar }, id),
    unarchiveAccount: (id) => unarchiveAccount({ ...repos, ids, calendar }, id),
    deleteAccount: (id) => deleteAccount({ ...repos, ids, calendar }, id),
    moveAccount: (id, toIndex) => moveAccount(repos, id, toIndex),
    setStatementAmount: (id, closedOn, amount) => setStatementAmount(repos, id, closedOn, amount),
    saveSetupProgress: (progress) => saveSetupProgress(repos, progress),
    enableAppLock: (prompt) => enableAppLock(security, prompt),
    disableAppLock: () => disableAppLock(security),
    setRequireAfter: (requireAfter) => setRequireAfter(security, requireAfter),
    hideAmounts: () => hideAmounts(security),
    showAmounts: (prompt) => showAmounts(security, prompt),
    setTheme: (theme) => setTheme(security, theme),
    exportData: (input, prompt) =>
      exportData({ ...repos, calendar, clock, deviceAuth, files }, input, prompt),
    exportPreview: (format, range) => exportPreview({ ...repos, calendar, clock }, format, range),
    scheduleReminders: (copy) => scheduleReminders({ ...repos, calendar, clock, notifier }, copy),
    saveReminderSettings: (settings) => saveReminderSettings(repos, settings),
    finishSetup: (progress, language) =>
      finishSetup({ ...repos, ids, calendar }, progress, language),
    leaveSetup: () => leaveSetup({ ...repos, calendar }),
    recordEntry: (input) => recordEntry({ ...repos, ids, calendar, corrections: repos.ai }, input),
    recordTransfer: (input) => recordTransfer({ ...repos, ids, calendar }, input),
    recordSeries: (input) => recordSeries({ ...repos, ids, calendar }, input),
    extendSeries: () => extendSeries({ ...repos, ids, calendar }),
    deleteSeries: (scheduleId) => deleteSeries(repos, scheduleId),
    confirmOccurrence: (input) => confirmOccurrence({ ...repos, ids, calendar }, input),
    skipOccurrence: (id) => skipOccurrence({ ...repos, ids, calendar }, id),
    undoOccurrence: (receipt) => undoOccurrence({ ...repos, ids, calendar }, receipt),
    endSeries: (scheduleId) => endSeries({ ...repos, ids, calendar }, scheduleId),
    deleteThisAndFuture: (transactionId) =>
      deleteThisAndFuture({ ...repos, ids, calendar }, transactionId),
    deleteFutureOfSeries: (scheduleId) =>
      deleteFutureOfSeries({ ...repos, ids, calendar }, scheduleId),
    editThisAndFuture: (input) => editThisAndFuture({ ...repos, ids, calendar }, input),
    updateSeries: (input) => updateSeries({ ...repos, ids, calendar }, input),
    restoreSeries: (undo) => restoreSeries(repos, undo),
    updateTransaction: (input) =>
      updateTransaction({ ...repos, calendar, corrections: repos.ai }, input),
    duplicateTransaction: (id) => duplicateTransaction({ ...repos, ids, calendar }, id),
    createCategory: (input) => createCategory({ ...repos, ids }, input),
    updateCategory: (id, input) => updateCategory({ ...repos, ids }, id, input),
    setCategoryHidden: (id, hidden) => setCategoryHidden({ ...repos, ids }, id, hidden),
    deleteCategory: (id, options) => deleteCategory({ ...repos, ids }, id, options),
    restoreCategoryDeletion: (deletion) => restoreCategoryDeletion({ ...repos, ids }, deletion),
    moveCategory: (id, toIndex) => moveCategory({ ...repos, ids }, id, toIndex),
    setEntriesCategory: (entryIds, categoryId) => setEntriesCategory(repos, entryIds, categoryId),
    restoreEntries: (originals) => restoreEntries(repos, originals),
    deleteEntry: async (id) => {
      const before = await repos.transactions.getTransaction(id);
      await deleteEntry(repos, id);
      await replanAfter({ ...repos, ids, calendar }, before);
    },
    restoreEntry: async (id) => {
      await restoreEntry(repos, id);
      await replanAfter({ ...repos, ids, calendar }, await repos.transactions.getTransaction(id));
    },
  };
}
