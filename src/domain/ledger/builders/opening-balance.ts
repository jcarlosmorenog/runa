import { DomainError } from '../../errors';
import { type Money, negate } from '../../money';
import { accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type OpeningBalanceInput = {
  readonly accountId: string;
  /** Today's balance; negative for money owed (a card's balance). */
  readonly balance: Money;
};

/** Account +balance · Opening Balance −balance (S1). Never income: it stays out of Net balance. */
export function buildOpeningBalance({ accountId, balance }: OpeningBalanceInput): TransactionDraft {
  if (balance.amountMinor === 0) {
    throw new DomainError('invalid_amount', 'An opening balance of zero needs no transaction');
  }
  return {
    kind: 'opening_balance',
    postings: [
      posting(accountRef(accountId), balance),
      posting(systemRef('opening_balance'), negate(balance)),
    ],
    fxRate: null,
  };
}
