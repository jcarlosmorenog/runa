import { DomainError } from '@/domain/errors';
import {
  DEFAULT_LABEL_SEED,
  type Transaction,
  buildTransaction,
  transferShape,
} from '@/domain/ledger';
import type { Money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

export type RecordTransferDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Quick add, Transfer tab (Flow 3): a transfer, card payment or exchange, by the two accounts. */
export type RecordTransferInput = {
  fromAccountId: string;
  toAccountId: string;
  /** In the From currency: the amount moved, or "You send" on an exchange. */
  amount: Money;
  /** Exchanges only: "You receive", in the To currency. */
  received?: Money;
  /** In the From currency, recorded as an expense in Fees (R3). */
  fee?: Money;
  /** A movement category; undefined = the automatic label for the shape. */
  labelCategoryId?: string | null;
  description: string;
  day: LocalDate;
};

/**
 * Saves a move between accounts. Never touches Net balance except the fee (R8). A future day is
 * saved as `scheduled` (R4).
 */
export async function recordTransfer(
  { accounts, categories, transactions, ids, calendar }: RecordTransferDeps,
  input: RecordTransferInput,
): Promise<Transaction> {
  const [from, to] = await Promise.all([
    accounts.getAccount(input.fromAccountId),
    accounts.getAccount(input.toAccountId),
  ]);
  if (!from || from.archived || !to || to.archived) {
    throw new DomainError('unknown_account', 'Both accounts must exist and be open');
  }
  if (input.amount.currency !== from.currency) {
    throw new DomainError('currency_mismatch', `${from.name} is in ${from.currency}`);
  }

  const shape = transferShape(from, to);
  const feeCategory = input.fee ? await categories.getBuiltInCategory('fees') : null;
  if (input.fee && !feeCategory) {
    throw new DomainError('invalid_category', 'The built-in Fees category is missing');
  }
  const fee =
    input.fee && feeCategory ? { amount: input.fee, categoryId: feeCategory.id } : undefined;

  let draft;
  if (shape === 'exchange') {
    if (!input.received || input.received.currency !== to.currency) {
      throw new DomainError(
        'currency_mismatch',
        `An exchange needs the amount received in ${to.currency}`,
      );
    }
    draft = buildTransaction('exchange', {
      fromAccountId: from.id,
      toAccountId: to.id,
      sent: input.amount,
      received: input.received,
      fee,
    });
  } else {
    draft = buildTransaction(shape, {
      fromAccountId: from.id,
      toAccountId: to.id,
      amount: input.amount,
      fee,
    });
  }

  return transactions.saveTransaction({
    ...draft,
    id: ids.next(),
    seq: null,
    occurredOn: input.day,
    occurredAt: calendar.atCurrentTime(input.day),
    timeZone: calendar.timeZone(),
    status: input.day > calendar.today() ? 'scheduled' : 'cleared',
    description: input.description.trim(),
    labelCategoryId: await resolveLabel(categories, shape, input.labelCategoryId),
    source: 'manual',
    scheduleId: null,
  });
}

/** The chosen movement label, or the shape's seeded one if it still exists. */
async function resolveLabel(
  categories: CategoryReader,
  shape: keyof typeof DEFAULT_LABEL_SEED,
  chosen: string | null | undefined,
): Promise<string | null> {
  if (chosen === null) return null;
  if (chosen !== undefined) {
    const label = await categories.getCategory(chosen);
    if (!label || label.type !== 'movement') {
      throw new DomainError('invalid_category', `Category ${chosen} is not a movement label`);
    }
    return label.id;
  }
  const movements = await categories.listCategories({ type: 'movement', includeHidden: true });
  return movements.find((c) => c.seedKey === DEFAULT_LABEL_SEED[shape])?.id ?? null;
}
