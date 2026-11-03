import { USER_CHOICE } from '@/domain/ai';
import { DomainError } from '@/domain/errors';
import {
  MAX_INSTALLMENTS,
  MIN_INSTALLMENTS,
  billedInstallments,
  firstStatementFor,
} from '@/domain/finance';
import { type Installments, type Transaction, changeOf } from '@/domain/ledger';
import type {
  AccountReader,
  CategoryReader,
  CorrectionLog,
  LocalCalendar,
  TimeOfDay,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { type LedgerChange, draftFor } from './drafts';

export type UpdateTransactionDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  calendar: LocalCalendar;
  corrections?: CorrectionLog;
};

/** Edit sheet (Flow 2 D, Flow 3 E): the whole entry as edited. */
export type UpdateTransactionInput = {
  id: string;
  change: LedgerChange;
  description: string;
  day: LocalDate;
  time: TimeOfDay;
  /**
   * Pending or Cleared; a future day is scheduled whatever this says (R4), and a scheduled entry
   * stays scheduled: only Confirm makes it real (Flow 4).
   */
  status: 'pending' | 'cleared';
  /** MSI months on a card expense; null = paid at once; undefined = keep the plan as it is. */
  installments?: number | null;
};

/**
 * Saves an edit: postings rebuilt like a new entry, same id and TXN number. Switching type
 * (Expense → Transfer) is just a different change (Flow 3 E).
 */
export async function updateTransaction(
  deps: UpdateTransactionDeps,
  { id, change, description, day, time, status, installments }: UpdateTransactionInput,
): Promise<Transaction> {
  const existing = await deps.transactions.getTransaction(id);
  if (!existing) throw new DomainError('unknown_transaction', `No transaction ${id}`);
  const { draft, labelCategoryId } = await draftFor(deps, change);
  const plan = await nextInstallments(deps, existing, change, day, installments);
  // AI harness: a suggested category the user changes becomes their choice and a training label.
  const before = changeOf(existing);
  const recategorized =
    (change.kind === 'expense' || change.kind === 'income') &&
    before?.kind === change.kind &&
    before.categoryId !== change.categoryId;
  if (recategorized && existing.categorization && existing.categorization.source !== 'user') {
    await deps.corrections?.recordCorrection({
      transactionId: id,
      input: {
        kind: change.kind,
        description: description.trim(),
        amount: change.amount,
        accountId: change.accountId,
      },
      suggestion: {
        categoryId: before.categoryId,
        confidence: existing.categorization.confidence ?? 0,
        source: existing.categorization.source,
        modelVersion: existing.categorization.modelVersion ?? '',
      },
      finalCategoryId: change.categoryId,
      at: deps.calendar.atCurrentTime(deps.calendar.today()),
    });
  }
  return deps.transactions.saveTransaction({
    ...existing,
    ...draft,
    occurredOn: day,
    occurredAt: deps.calendar.instantAt(day, time),
    timeZone: deps.calendar.timeZone(),
    status: day > deps.calendar.today() || existing.status === 'scheduled' ? 'scheduled' : status,
    description: description.trim(),
    labelCategoryId,
    installments: plan,
    ...(recategorized ? { categorization: USER_CHOICE } : {}),
  });
}

/**
 * The plan after an edit. Only a card expense keeps one; switching account or type drops it. Its
 * months can change only until the first installment is billed (Flow 2 D).
 */
async function nextInstallments(
  deps: UpdateTransactionDeps,
  existing: Transaction,
  change: LedgerChange,
  day: LocalDate,
  months: number | null | undefined,
): Promise<Installments | null> {
  if (change.kind !== 'expense') return null;
  const account = await deps.accounts.getAccount(change.accountId);
  const terms = account?.cardTerms;
  if (!terms) return null;
  const sameCard = existing.postings.some(
    (p) => p.ref.type === 'account' && p.ref.id === change.accountId,
  );
  const current = sameCard ? existing.installments : null;
  if (months === undefined) return current;
  if ((current?.months ?? null) === months) return current;
  const today = deps.calendar.today();
  if (current && billedInstallments(current, today, terms.statementDay) > 0) {
    throw new DomainError('installments_locked', 'The first installment is already billed');
  }
  if (months === null) return null;
  if (!Number.isInteger(months) || months < MIN_INSTALLMENTS || months > MAX_INSTALLMENTS) {
    throw new DomainError('invalid_installments', `Installments must be 2 to 48, got ${months}`);
  }
  return { months, firstStatement: firstStatementFor(day, terms.statementDay) };
}
