import { type Suggestion, categorizationOf } from '@/domain/ai';
import { DomainError } from '@/domain/errors';
import { MAX_INSTALLMENTS, MIN_INSTALLMENTS, firstStatementFor } from '@/domain/finance';
import type { Installments, Transaction } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  CorrectionLog,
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
  /** AI harness: changed suggestions are logged as training labels. */
  corrections?: CorrectionLog;
};

/** Quick add (Flow 2 B): one expense or income. */
export type RecordEntryInput = EntryFields & {
  description: string;
  /** The day selected in the date navigator; the time is now. */
  day: LocalDate;
  /** MSI (S3): pay a card expense in this many monthly installments. */
  installments?: number;
  /** The category suggestion that was shown (AI harness), if any. */
  suggestion?: Suggestion | null;
};

/**
 * Saves an expense or income. A future day is saved as `scheduled` (R4) and stays out of balances
 * until confirmed (Flow 4); today or earlier is `cleared`.
 */
export async function recordEntry(
  deps: RecordEntryDeps,
  { description, day, installments, suggestion, ...entry }: RecordEntryInput,
): Promise<Transaction> {
  const { draft } = await draftFor(deps, entry);
  const plan = installments ? await installmentPlan(deps, entry, day, installments) : null;
  const saved = await deps.transactions.saveTransaction({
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
    installments: plan,
    categorization: categorizationOf(suggestion, entry.categoryId),
  });
  if (suggestion && suggestion.categoryId !== entry.categoryId) {
    await deps.corrections?.recordCorrection({
      transactionId: saved.id,
      input: {
        kind: entry.kind,
        description: description.trim(),
        amount: entry.amount,
        accountId: entry.accountId,
      },
      suggestion,
      finalCategoryId: entry.categoryId,
      at: deps.calendar.atCurrentTime(deps.calendar.today()),
    });
  }
  return saved;
}

/**
 * The full amount posts today (Net balance counts it in full, R14); the card bills one
 * installment per statement from the next one (S3).
 */
async function installmentPlan(
  { accounts }: Pick<RecordEntryDeps, 'accounts'>,
  entry: EntryFields,
  day: LocalDate,
  months: number,
): Promise<Installments> {
  const account = await accounts.getAccount(entry.accountId);
  if (entry.kind !== 'expense' || !account?.cardTerms) {
    throw new DomainError('invalid_installments', 'Installments are for credit card expenses');
  }
  if (!Number.isInteger(months) || months < MIN_INSTALLMENTS || months > MAX_INSTALLMENTS) {
    throw new DomainError('invalid_installments', `Installments must be 2 to 48, got ${months}`);
  }
  return { months, firstStatement: firstStatementFor(day, account.cardTerms.statementDay) };
}
