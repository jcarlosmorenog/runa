import { add, assertPositive, assertSameCurrency, type Money, negate } from '../../money';
import { accountRef, categoryRef, type Posting, posting } from '../posting';

/** Optional fee on a transfer or exchange, in the source currency, recorded as an expense (R3). */
export type Fee = { readonly amount: Money; readonly categoryId: string };

/** The source account pays amount + fee; the fee becomes a `fee`-role expense posting. */
export function chargeSource(
  accountId: string,
  amount: Money,
  fee: Fee | undefined,
): { source: Posting; feePostings: Posting[] } {
  if (!fee) return { source: posting(accountRef(accountId), negate(amount)), feePostings: [] };
  assertPositive(fee.amount, 'fee');
  assertSameCurrency(amount, fee.amount);
  return {
    source: posting(accountRef(accountId), negate(add(amount, fee.amount))),
    feePostings: [posting(categoryRef(fee.categoryId), fee.amount, 'fee')],
  };
}
