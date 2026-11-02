import { DomainError } from '@/domain/errors';
import {
  DEFAULT_LABEL_SEED,
  type EntryFields,
  type LedgerChange,
  type LoanPaymentFields,
  type MoveFields,
  type TransactionDraft,
  type TransferShape,
  buildTransaction,
  transferShape,
} from '@/domain/ledger';
import type { AccountReader, CategoryReader } from '@/domain/ports';

type Readers = { accounts: AccountReader; categories: CategoryReader };

export type { EntryFields, LedgerChange, LoanPaymentFields, MoveFields } from '@/domain/ledger';

/** Postings + label for a change, after checking accounts, currencies and categories. */
export async function draftFor(
  readers: Readers,
  change: LedgerChange,
): Promise<{ draft: TransactionDraft; labelCategoryId: string | null }> {
  if (change.kind === 'transfer') return moveDraft(readers, change);
  if (change.kind === 'loan_payment') {
    return { draft: await loanPaymentDraft(readers, change), labelCategoryId: null };
  }
  return { draft: await entryDraft(readers, change), labelCategoryId: null };
}

/** S10: both accounts open, the loan really a loan, all in its currency; interest in Interest. */
async function loanPaymentDraft(
  { accounts, categories }: Readers,
  change: LoanPaymentFields,
): Promise<TransactionDraft> {
  const [from, loan] = await Promise.all([
    accounts.getAccount(change.fromAccountId),
    accounts.getAccount(change.loanAccountId),
  ]);
  if (!from || from.archived || !loan || loan.archived || loan.type !== 'loan') {
    throw new DomainError('unknown_account', 'A loan payment needs an open account and loan');
  }
  if (from.currency !== loan.currency || change.principal.currency !== loan.currency) {
    throw new DomainError('currency_mismatch', `${loan.name} is paid in ${loan.currency}`);
  }
  const interest = await categories.getBuiltInCategory('interest');
  if (!interest)
    throw new DomainError('invalid_category', 'The built-in Interest category is missing');
  return buildTransaction('loan_payment', {
    fromAccountId: from.id,
    loanAccountId: loan.id,
    interestCategoryId: interest.id,
    principal: change.principal,
    interest: change.interest,
    vat: change.vat,
  });
}

async function entryDraft(
  { accounts, categories }: Readers,
  { kind, accountId, categoryId, amount }: EntryFields,
): Promise<TransactionDraft> {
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
  return buildTransaction(kind, { accountId, categoryId, amount });
}

async function moveDraft(
  { accounts, categories }: Readers,
  input: MoveFields,
): Promise<{ draft: TransactionDraft; labelCategoryId: string | null }> {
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

  let draft: TransactionDraft;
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
  return { draft, labelCategoryId: await resolveLabel(categories, shape, input.labelCategoryId) };
}

/** The chosen movement label, or the shape's seeded one if it still exists. */
async function resolveLabel(
  categories: CategoryReader,
  shape: TransferShape,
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
