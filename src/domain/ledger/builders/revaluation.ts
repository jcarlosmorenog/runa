import { DomainError } from '../../errors';
import { type Money, negate } from '../../money';
import { accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type RevaluationInput = { readonly accountId: string; readonly difference: Money };

/** Account ±Δ · Unrealized G/L ∓Δ (Data model). Revaluations never change Net balance. */
export function buildRevaluation({ accountId, difference }: RevaluationInput): TransactionDraft {
  if (difference.amountMinor === 0) {
    throw new DomainError('invalid_amount', 'A revaluation that changes nothing needs no entry');
  }
  return {
    kind: 'revaluation',
    postings: [
      posting(accountRef(accountId), difference),
      posting(systemRef('unrealized_gain_loss'), negate(difference)),
    ],
    fxRate: null,
  };
}
