import { BASE_CURRENCY } from '@/domain/finance';
import {
  type CsvColumn,
  type DayRange,
  dataSetJson,
  inRange,
  transactionsCsv,
} from '@/domain/export';
import { type DayEntry, toDayEntry } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  Clock,
  DeviceAuth,
  DeviceAuthResult,
  ExportFile,
  FileExporter,
  FxRateReader,
  LocalCalendar,
  ScheduleReader,
  SettingsReader,
  TransactionReader,
} from '@/domain/ports';
import { type LocalDate, localDate } from '@/domain/time';

export type ExportDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader;
  schedules: ScheduleReader;
  rates: FxRateReader;
  settings: SettingsReader;
  calendar: LocalCalendar;
  clock: Clock;
};

/** Flow 9 I · Range: All time · This year · Custom (CSV only). */
export type ExportRange =
  | { readonly kind: 'all' }
  | { readonly kind: 'year' }
  | { readonly kind: 'custom'; readonly from: LocalDate; readonly to: LocalDate };

/** The CSV's words in the app's language (domain stays language-free). */
export type CsvCopy = {
  readonly titles: Readonly<Record<CsvColumn, string>>;
  type(entry: DayEntry): string;
  status(entry: DayEntry): string;
};

export type ExportInput =
  | { readonly format: 'csv'; readonly range: ExportRange; readonly copy: CsvCopy }
  | { readonly format: 'json'; readonly range: Exclude<ExportRange, { kind: 'custom' }> };

function dayRange(range: ExportRange, today: LocalDate): DayRange {
  if (range.kind === 'all') return { from: null, to: null };
  if (range.kind === 'year') return { from: localDate(`${today.slice(0, 4)}-01-01`), to: null };
  return range.from <= range.to
    ? { from: range.from, to: range.to }
    : { from: range.to, to: range.from };
}

async function load(deps: ExportDeps, range: ExportRange) {
  const today = deps.calendar.today();
  const all = await deps.transactions.allTransactions();
  const days = dayRange(range, today);
  return {
    today,
    firstDay: all[0]?.occurredOn ?? null,
    transactions: all.filter((t) => inRange(t.occurredOn, days)),
    accounts: await deps.accounts.listAccounts({ includeArchived: true }),
    categories: await deps.categories.listCategories({ includeHidden: true }),
    schedules: await deps.schedules.listSchedules(),
  };
}

const fileName = (format: ExportInput['format'], today: LocalDate) => `runa-${today}.${format}`;

/** What the file will hold (Flow 9 I preview card): entries, accounts and their currencies. */
export type ExportPreview = {
  readonly name: string;
  readonly entries: number;
  readonly accounts: number;
  readonly currencies: readonly string[];
  /** The oldest entry on this iPhone ("All time · Since Mar 2025"). */
  readonly firstDay: LocalDate | null;
};

export async function exportPreview(
  deps: ExportDeps,
  format: ExportInput['format'],
  range: ExportRange,
): Promise<ExportPreview> {
  const data = await load(deps, range);
  const used = new Set(
    data.transactions.flatMap((t) =>
      t.postings.flatMap((p) => (p.ref.type === 'account' ? [p.ref.id] : [])),
    ),
  );
  const accounts = data.accounts.filter((a) => used.has(a.id));
  return {
    name: fileName(format, data.today),
    entries: data.transactions.length,
    accounts: accounts.length,
    currencies: [...new Set(accounts.map((a) => a.currency))],
    firstDay: data.firstDay,
  };
}

/** Flow 9 I: the file, named runa-2026-10-21.csv / .json. Works offline (what's on this iPhone). */
export async function buildExport(deps: ExportDeps, input: ExportInput): Promise<ExportFile> {
  const { today, transactions, accounts, categories, schedules } = await load(deps, input.range);
  if (input.format === 'json') {
    return {
      name: fileName('json', today),
      mimeType: 'application/json',
      content: dataSetJson({
        exportedAt: new Date(deps.clock.now()).toISOString(),
        baseCurrency: (await deps.settings.getSetting('baseCurrency')) ?? BASE_CURRENCY,
        accounts,
        categories,
        transactions,
        schedules,
        rates: await deps.rates.listRates(),
      }),
    };
  }
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const scheduleById = new Map(schedules.map((s) => [s.id, s]));
  const lookup = {
    account: (id: string) => accountById.get(id),
    category: (id: string) => categoryById.get(id),
    schedule: (id: string) => scheduleById.get(id),
  };
  const entries = transactions.map((t) => toDayEntry(t, lookup));
  return {
    name: fileName('csv', today),
    mimeType: 'text/csv',
    content: transactionsCsv(entries, input.copy.titles, input.copy.type, input.copy.status),
  };
}

/** Flow 9 I · Export: always asks Face ID (amounts are real even with Hide amounts on). */
export async function exportData(
  deps: ExportDeps & { deviceAuth: DeviceAuth; files: FileExporter },
  input: ExportInput,
  prompt: Parameters<DeviceAuth['authenticate']>[0],
): Promise<DeviceAuthResult | 'shared' | 'cancelled'> {
  const auth = await deps.deviceAuth.authenticate(prompt);
  if (auth !== 'success') return auth;
  return deps.files.share(await buildExport(deps, input));
}
