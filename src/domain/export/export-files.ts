import type { Account } from '../accounts';
import type { Category } from '../categories';
import type { DayEntry, Transaction } from '../ledger';
import { type Money, minorUnits, toMajor } from '../money';
import type { DatedRate } from '../finance/rates';
import type { Schedule } from '../schedules';
import type { LocalDate } from '../time';

/** Flow 9 I · CSV columns, in order; their titles come from the app's language. */
export const CSV_COLUMNS = [
  'date',
  'type',
  'status',
  'account',
  'toAccount',
  'category',
  'description',
  'amount',
  'currency',
  'fee',
  'sent',
  'sentCurrency',
] as const;
export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** A plain decimal a spreadsheet reads as a number: -1234.50 (no grouping, dot decimals). */
export function plainAmount(value: Money): string {
  return toMajor(value).toFixed(minorUnits(value.currency));
}

function cell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Flow 9 I · CSV: one row per entry, for spreadsheets (RFC 4180 quoting, CRLF lines). */
export function transactionsCsv(
  entries: readonly DayEntry[],
  titles: Readonly<Record<CsvColumn, string>>,
  typeLabel: (entry: DayEntry) => string,
  statusLabel: (entry: DayEntry) => string,
): string {
  const rows = entries.map((entry) => {
    const values: Record<CsvColumn, string> = {
      date: entry.occurredOn,
      type: typeLabel(entry),
      status: statusLabel(entry),
      account: entry.account.name,
      toAccount: entry.toAccount?.name ?? '',
      category: entry.category?.name ?? '',
      description: entry.description,
      amount: plainAmount(entry.amount),
      currency: entry.amount.currency,
      fee: entry.fee ? plainAmount(entry.fee) : '',
      sent: entry.sent ? plainAmount(entry.sent) : '',
      sentCurrency: entry.sent?.currency ?? '',
    };
    return CSV_COLUMNS.map((column) => cell(values[column])).join(',');
  });
  return (
    [CSV_COLUMNS.map((column) => cell(titles[column])).join(','), ...rows].join('\r\n') + '\r\n'
  );
}

/** Everything on this iPhone (Flow 9 I · JSON). */
export type DataSet = {
  readonly exportedAt: string;
  readonly baseCurrency: string;
  readonly accounts: readonly Account[];
  readonly categories: readonly Category[];
  readonly transactions: readonly Transaction[];
  readonly schedules: readonly Schedule[];
  readonly rates: readonly DatedRate[];
};

/** Flow 9 I · JSON: the whole data set, versioned so a future import can read it. */
export function dataSetJson(data: DataSet): string {
  return JSON.stringify({ app: 'Runa', format: 1, ...data }, null, 2);
}

/** Inclusive day range; null ends are open. */
export type DayRange = { readonly from: LocalDate | null; readonly to: LocalDate | null };

export const inRange = (day: LocalDate, range: DayRange) =>
  (!range.from || day >= range.from) && (!range.to || day <= range.to);
