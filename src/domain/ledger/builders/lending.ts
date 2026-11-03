import { DomainError } from '../../errors';
import { type Money, add, assertPositive, assertSameCurrency, negate } from '../../money';
import { type Posting, accountRef, categoryRef, posting } from '../posting';
import type { TransactionDraft } from '../transaction';

export type LendingInput = {
  readonly fromAccountId: string;
  /** The money-lent asset. */
  readonly lentAccountId: string;
  readonly amount: Money;
};

/** Flow 5 G · Lent from / Lend more: From −amount · Money lent +amount. Not spending. */
export function buildLending({
  fromAccountId,
  lentAccountId,
  amount,
}: LendingInput): TransactionDraft {
  assertPositive(amount, 'amount');
  if (fromAccountId === lentAccountId) {
    throw new DomainError('same_account', 'Lend from another account');
  }
  return {
    kind: 'lending',
    postings: [
      posting(accountRef(fromAccountId), negate(amount)),
      posting(accountRef(lentAccountId), amount),
    ],
    fxRate: null,
  };
}

export type LendingRepaymentInput = {
  readonly lentAccountId: string;
  readonly intoAccountId: string;
  /** What lowers the amount owed. */
  readonly principal: Money;
  /** Of which interest: income (Interest earned by default). */
  readonly interest: Money;
  readonly interestCategoryId: string | null;
};

/**
 * Flow 5 G · Record repayment: Into +(principal + interest) · Money lent −principal · Interest
 * earned −interest (role interest, counts in Net balance as income).
 */
export function buildLendingRepayment({
  lentAccountId,
  intoAccountId,
  principal,
  interest,
  interestCategoryId,
}: LendingRepaymentInput): TransactionDraft {
  assertSameCurrency(principal, interest);
  if (principal.amountMinor < 0 || interest.amountMinor < 0) {
    throw new DomainError('invalid_amount', 'Principal and interest are 0 or more');
  }
  const total = add(principal, interest);
  assertPositive(total, 'repayment');
  if (intoAccountId === lentAccountId) {
    throw new DomainError('same_account', 'The money goes to another account');
  }
  const legs: Posting[] = [posting(accountRef(intoAccountId), total)];
  if (principal.amountMinor > 0) legs.push(posting(accountRef(lentAccountId), negate(principal)));
  if (interest.amountMinor > 0) {
    if (!interestCategoryId) {
      throw new DomainError('unknown_category', 'Interest needs an income category');
    }
    legs.push(posting(categoryRef(interestCategoryId), negate(interest), 'interest'));
  }
  return { kind: 'lending_repayment', postings: legs, fxRate: null };
}
