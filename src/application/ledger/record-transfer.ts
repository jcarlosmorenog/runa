import type { Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { type MoveFields, draftFor } from './drafts';

export type RecordTransferDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Quick add, Transfer tab (Flow 3): a transfer, card payment or exchange, by the two accounts. */
export type RecordTransferInput = Omit<MoveFields, 'kind'> & {
  description: string;
  day: LocalDate;
};

/**
 * Saves a move between accounts. Never touches Net balance except the fee (R8). A future day is
 * saved as `scheduled` (R4).
 */
export async function recordTransfer(
  deps: RecordTransferDeps,
  { description, day, ...move }: RecordTransferInput,
): Promise<Transaction> {
  const { draft, labelCategoryId } = await draftFor(deps, { kind: 'transfer', ...move });
  return deps.transactions.saveTransaction({
    ...draft,
    id: deps.ids.next(),
    seq: null,
    occurredOn: day,
    occurredAt: deps.calendar.atCurrentTime(day),
    timeZone: deps.calendar.timeZone(),
    status: day > deps.calendar.today() ? 'scheduled' : 'cleared',
    description: description.trim(),
    labelCategoryId,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
}
