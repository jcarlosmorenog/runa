import { DomainError } from '../../errors';
import { type Money, negate } from '../../money';
import { accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type AdjustmentInput = {
  readonly accountId: string;
  /** Real balance − balance in Runa; negative lowers the account. */
  readonly difference: Money;
};

/** Account +Δ · Balance Adjustment −Δ (Data model). Never income or expense: not in Net balance. */
export function buildAdjustment({ accountId, difference }: AdjustmentInput): TransactionDraft {
  if (difference.amountMinor === 0) {
    throw new DomainError('invalid_amount', 'A zero adjustment needs no transaction');
  }
  return {
    kind: 'adjustment',
    postings: [
      posting(accountRef(accountId), difference),
      posting(systemRef('balance_adjustment'), negate(difference)),
    ],
    fxRate: null,
  };
}
