import { assertPositive, type Money, negate } from '../../money';
import { accountRef, categoryRef, posting } from '../posting';
import type { TransactionDraft } from '../transaction';

export type IncomeInput = {
  readonly accountId: string;
  readonly categoryId: string;
  readonly amount: Money;
};

/** Account +amount · Category −amount, in the account's currency (S8). */
export function buildIncome({ accountId, categoryId, amount }: IncomeInput): TransactionDraft {
  assertPositive(amount, 'amount');
  return {
    kind: 'income',
    postings: [
      posting(accountRef(accountId), amount),
      posting(categoryRef(categoryId), negate(amount)),
    ],
    fxRate: null,
  };
}
