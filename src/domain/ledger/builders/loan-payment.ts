import { DomainError } from '../../errors';
import { type Money, add, assertPositive, assertSameCurrency, negate } from '../../money';
import { accountRef, categoryRef, posting } from '../posting';
import type { TransactionDraft } from '../transaction';

export type LoanPaymentInput = {
  readonly fromAccountId: string;
  readonly loanAccountId: string;
  /** The built-in Interest category: interest and the VAT on it are expenses there. */
  readonly interestCategoryId: string;
  readonly principal: Money;
  readonly interest: Money;
  readonly vat: Money;
};

/**
 * S10: From −total · Loan +principal (principal) · Interest +interest (interest) · Interest +VAT
 * (tax). Interest and VAT count in Net balance; principal doesn't. Zero interest or VAT is left out.
 */
export function buildLoanPayment({
  fromAccountId,
  loanAccountId,
  interestCategoryId,
  principal,
  interest,
  vat,
}: LoanPaymentInput): TransactionDraft {
  if (fromAccountId === loanAccountId) {
    throw new DomainError('same_account', 'A loan payment comes from another account');
  }
  assertPositive(principal, 'principal');
  for (const part of [interest, vat]) {
    assertSameCurrency(principal, part);
    if (part.amountMinor < 0) throw new DomainError('invalid_amount', 'Interest and VAT are ≥ 0');
  }
  const total = add(add(principal, interest), vat);
  return {
    kind: 'loan_payment',
    postings: [
      posting(accountRef(fromAccountId), negate(total)),
      posting(accountRef(loanAccountId), principal, 'principal'),
      ...(interest.amountMinor > 0
        ? [posting(categoryRef(interestCategoryId), interest, 'interest')]
        : []),
      ...(vat.amountMinor > 0 ? [posting(categoryRef(interestCategoryId), vat, 'tax')] : []),
    ],
    fxRate: null,
  };
}
