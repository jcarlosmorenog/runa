import { DomainError } from '../../errors';
import { add, assertPositive, assertSameCurrency, type Money, negate } from '../../money';
import { accountRef, categoryRef, type Posting, posting } from '../posting';
import type { TransactionDraft } from '../transaction';

export type TransferInput = {
  readonly fromAccountId: string;
  readonly toAccountId: string;
  readonly amount: Money;
  /** Optional fee charged to the source account, recorded as an expense (R3). */
  readonly fee?: { readonly amount: Money; readonly categoryId: string };
};

/** From −(amount + fee) · To +amount · Fees +fee (S6). Same currency only; otherwise use exchange. */
export function buildTransfer({
  fromAccountId,
  toAccountId,
  amount,
  fee,
}: TransferInput): TransactionDraft {
  if (fromAccountId === toAccountId) {
    throw new DomainError('same_account', 'Transfer needs two different accounts');
  }
  assertPositive(amount, 'amount');
  if (fee) {
    assertPositive(fee.amount, 'fee');
    assertSameCurrency(amount, fee.amount);
  }

  const postings: Posting[] = [
    posting(accountRef(fromAccountId), negate(fee ? add(amount, fee.amount) : amount)),
    posting(accountRef(toAccountId), amount),
  ];
  if (fee) postings.push(posting(categoryRef(fee.categoryId), fee.amount, 'fee'));

  return { kind: 'transfer', postings, fxRate: null };
}
