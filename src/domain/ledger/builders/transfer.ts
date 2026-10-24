import { DomainError } from '../../errors';
import { assertPositive, type Money } from '../../money';
import { accountRef, posting } from '../posting';
import type { TransactionDraft } from '../transaction';
import { chargeSource, type Fee } from './fee';

export type TransferInput = {
  readonly fromAccountId: string;
  readonly toAccountId: string;
  readonly amount: Money;
  readonly fee?: Fee;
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
  const { source, feePostings } = chargeSource(fromAccountId, amount, fee);
  return {
    kind: 'transfer',
    postings: [source, posting(accountRef(toAccountId), amount), ...feePostings],
    fxRate: null,
  };
}
