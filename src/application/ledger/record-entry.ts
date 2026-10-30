import type { Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { type EntryFields, draftFor } from './drafts';

export type RecordEntryDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Quick add (Flow 2 B): one expense or income. */
export type RecordEntryInput = EntryFields & {
  description: string;
  /** The day selected in the date navigator; the time is now. */
  day: LocalDate;
};

/**
 * Saves an expense or income. A future day is saved as `scheduled` (R4) and stays out of balances
 * until confirmed (Flow 4); today or earlier is `cleared`.
 */
export async function recordEntry(
  deps: RecordEntryDeps,
  { description, day, ...entry }: RecordEntryInput,
): Promise<Transaction> {
  const { draft } = await draftFor(deps, entry);
  return deps.transactions.saveTransaction({
    ...draft,
    id: deps.ids.next(),
    seq: null,
    occurredOn: day,
    occurredAt: deps.calendar.atCurrentTime(day),
    timeZone: deps.calendar.timeZone(),
    status: day > deps.calendar.today() ? 'scheduled' : 'cleared',
    description: description.trim(),
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
  });
}
