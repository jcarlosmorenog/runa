import { DomainError } from '@/domain/errors';
import { type Transaction, buildTransaction } from '@/domain/ledger';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

export type RecordEntryDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Quick add (Flow 2 B): one expense or income. */
export type RecordEntryInput = {
  kind: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  /** In the account's currency. */
  amount: Money;
  description: string;
  /** The day selected in the date navigator; the time is now. */
  day: LocalDate;
};

/**
 * Saves an expense or income. A future day is saved as `scheduled` (R4) and stays out of balances
 * until confirmed (Flow 4); today or earlier is `cleared`.
 */
export async function recordEntry(
  { accounts, categories, transactions, ids, calendar }: RecordEntryDeps,
  { kind, accountId, categoryId, amount, description, day }: RecordEntryInput,
): Promise<Transaction> {
  const account = await accounts.getAccount(accountId);
  if (!account || account.archived) {
    throw new DomainError('unknown_account', `No open account ${accountId}`);
  }
  if (amount.currency !== account.currency) {
    throw new DomainError(
      'currency_mismatch',
      `${account.name} is in ${account.currency}, got ${amount.currency}`,
    );
  }
  const category = await categories.getCategory(categoryId);
  if (!category || category.type !== kind) {
    throw new DomainError('invalid_category', `Category ${categoryId} is not an ${kind} category`);
  }

  const draft = buildTransaction(kind, { accountId, categoryId, amount });
  return transactions.saveTransaction({
    ...draft,
    id: ids.next(),
    seq: null,
    occurredOn: day,
    occurredAt: calendar.atCurrentTime(day),
    timeZone: calendar.timeZone(),
    status: day > calendar.today() ? 'scheduled' : 'cleared',
    description: description.trim(),
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
  });
}
