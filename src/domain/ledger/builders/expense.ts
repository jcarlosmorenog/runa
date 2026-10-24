import { assertPositive, type Money, negate } from '../../money';
import { accountRef, categoryRef, posting } from '../posting';
import type { TransactionDraft } from '../transaction';

export type ExpenseInput = {
  readonly accountId: string;
  readonly categoryId: string;
  readonly amount: Money;
};

/** Account −amount · Category +amount (S2). */
export function buildExpense({ accountId, categoryId, amount }: ExpenseInput): TransactionDraft {
  assertPositive(amount, 'amount');
  return {
    kind: 'expense',
    postings: [
      posting(accountRef(accountId), negate(amount)),
      posting(categoryRef(categoryId), amount),
    ],
    fxRate: null,
  };
}
