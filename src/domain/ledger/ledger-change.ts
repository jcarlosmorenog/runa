import type { Money } from '../money';
import type { Posting } from './posting';
import type { Transaction } from './transaction';

/** An expense or income: one account, one category (Flow 2 B). */
export type EntryFields = {
  kind: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  /** In the account's currency. */
  amount: Money;
};

/** A move between accounts (Flow 3). The accounts pick transfer, card payment or exchange. */
export type MoveFields = {
  kind: 'transfer';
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
};

/** A loan payment (S10): from an account to the loan, split into principal, interest and VAT. */
export type LoanPaymentFields = {
  kind: 'loan_payment';
  fromAccountId: string;
  loanAccountId: string;
  principal: Money;
  interest: Money;
  vat: Money;
};

export type LedgerChange = EntryFields | MoveFields | LoanPaymentFields;

const abs = (value: Money): Money =>
  value.amountMinor < 0 ? { ...value, amountMinor: -value.amountMinor } : value;

/**
 * Reads back what a saved expense, income, move or loan payment was typed as, so it can be rebuilt with a new
 * amount (confirming a scheduled entry, Flow 4 B). Other kinds have no form: null.
 */
export function changeOf(transaction: Transaction): LedgerChange | null {
  const { postings } = transaction;
  const accountLegs = postings.filter((p) => p.ref.type === 'account');
  const idOf = (leg: Posting | undefined) =>
    leg && (leg.ref.type === 'account' || leg.ref.type === 'category') ? leg.ref.id : null;

  if (transaction.kind === 'expense' || transaction.kind === 'income') {
    const account = accountLegs[0];
    const category = postings.find((p) => p.ref.type === 'category' && p.role !== 'fee');
    const accountId = idOf(account);
    const categoryId = idOf(category);
    if (!account || !accountId || !categoryId) return null;
    return { kind: transaction.kind, accountId, categoryId, amount: abs(account.amount) };
  }
  if (transaction.kind === 'loan_payment') {
    const from = idOf(accountLegs.find((p) => p.amount.amountMinor < 0));
    const loanLeg = postings.find((p) => p.role === 'principal');
    const loan = idOf(loanLeg);
    if (!from || !loanLeg || !loan) return null;
    const zero = { ...loanLeg.amount, amountMinor: 0 };
    return {
      kind: 'loan_payment',
      fromAccountId: from,
      loanAccountId: loan,
      principal: loanLeg.amount,
      interest: postings.find((p) => p.role === 'interest')?.amount ?? zero,
      vat: postings.find((p) => p.role === 'tax')?.amount ?? zero,
    };
  }
  if (
    transaction.kind !== 'transfer' &&
    transaction.kind !== 'card_payment' &&
    transaction.kind !== 'exchange'
  ) {
    return null;
  }
  const from = accountLegs.find((p) => p.amount.amountMinor < 0);
  const to = accountLegs.find((p) => p.amount.amountMinor > 0);
  const fromAccountId = idOf(from);
  const toAccountId = idOf(to);
  if (!to || !fromAccountId || !toAccountId) return null;
  const fee = postings.find((p) => p.role === 'fee')?.amount;
  const sent = postings.find(
    (p) => p.ref.type === 'system' && p.ref.account === 'fx_conversion' && p.amount.amountMinor > 0,
  )?.amount;
  return {
    kind: 'transfer',
    fromAccountId,
    toAccountId,
    amount: sent ?? to.amount,
    ...(sent && { received: to.amount }),
    ...(fee && { fee }),
    labelCategoryId: transaction.labelCategoryId,
  };
}
