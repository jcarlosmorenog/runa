import { DomainError } from '../../errors';
import { deriveRate, type Money, negate } from '../../money';
import { accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type ExchangeInput = {
  readonly fromAccountId: string;
  readonly toAccountId: string;
  readonly sent: Money;
  readonly received: Money;
};

/**
 * From −sent · FX +sent · FX −received · To +received (S9).
 * Rate = received ÷ sent; the spread vs Banxico is not recorded (R7).
 */
export function buildExchange({
  fromAccountId,
  toAccountId,
  sent,
  received,
}: ExchangeInput): TransactionDraft {
  if (fromAccountId === toAccountId) {
    throw new DomainError('same_account', 'Exchange needs two different accounts');
  }
  const fxRate = deriveRate(sent, received);
  const fx = systemRef('fx_conversion');
  return {
    kind: 'exchange',
    postings: [
      posting(accountRef(fromAccountId), negate(sent)),
      posting(fx, sent),
      posting(fx, negate(received)),
      posting(accountRef(toAccountId), received),
    ],
    fxRate,
  };
}
