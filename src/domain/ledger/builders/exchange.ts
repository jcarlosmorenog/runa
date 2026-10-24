import { DomainError } from '../../errors';
import { deriveRate, type Money, negate } from '../../money';
import { accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';
import { chargeSource, type Fee } from './fee';

export type ExchangeInput = {
  readonly fromAccountId: string;
  readonly toAccountId: string;
  readonly sent: Money;
  readonly received: Money;
  /** In the send currency (Flow 3 C). Not part of the rate. */
  readonly fee?: Fee;
};

/**
 * From −(sent + fee) · FX +sent · FX −received · To +received · Fees +fee (S9).
 * Rate = received ÷ sent; the spread vs Banxico is not recorded (R7).
 */
export function buildExchange({
  fromAccountId,
  toAccountId,
  sent,
  received,
  fee,
}: ExchangeInput): TransactionDraft {
  if (fromAccountId === toAccountId) {
    throw new DomainError('same_account', 'Exchange needs two different accounts');
  }
  const fxRate = deriveRate(sent, received);
  const { source, feePostings } = chargeSource(fromAccountId, sent, fee);
  const fx = systemRef('fx_conversion');
  return {
    kind: 'exchange',
    postings: [
      source,
      posting(fx, sent),
      posting(fx, negate(received)),
      posting(accountRef(toAccountId), received),
      ...feePostings,
    ],
    fxRate,
  };
}
