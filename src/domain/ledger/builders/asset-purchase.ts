import { DomainError } from '../../errors';
import { type Money, add, assertPositive, assertSameCurrency, negate } from '../../money';
import { type Posting, accountRef, categoryRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

/** A purchase fee (Flow 6 E): spending in Fees, paid from an account or added to the loan. */
export type PurchaseFee = {
  readonly amount: Money;
  /** null = added to the loan. */
  readonly fromAccountId: string | null;
};

export type AssetPurchaseInput = {
  readonly assetAccountId: string;
  readonly price: Money;
  /** Savings: from an account, or (null account) money already out of the balances. */
  readonly downPayment: { readonly fromAccountId: string | null; readonly amount: Money } | null;
  readonly loan: { readonly loanAccountId: string; readonly amount: Money } | null;
  readonly fees: readonly PurchaseFee[];
  /** The built-in Fees category; required when there are fees. */
  readonly feesCategoryId: string | null;
};

/**
 * S4: Asset +price · From −down payment · Loan −loan amount. Not spending: Net worth and Net
 * balance don't move. A down payment without an account comes from Opening Balance. Each fee:
 * Fees +fee (role fee) · From or Loan −fee, the only part that counts in Net balance.
 */
export function buildAssetPurchase({
  assetAccountId,
  price,
  downPayment,
  loan,
  fees,
  feesCategoryId,
}: AssetPurchaseInput): TransactionDraft {
  assertPositive(price, 'price');
  if (!downPayment && !loan) {
    throw new DomainError('invalid_amount', 'A purchase is paid with savings, a loan or both');
  }
  const parts = [downPayment?.amount, loan?.amount].filter((m): m is Money => !!m);
  let covered = { ...price, amountMinor: 0 };
  for (const part of parts) {
    assertSameCurrency(price, part);
    assertPositive(part, 'payment');
    covered = add(covered, part);
  }
  if (covered.amountMinor !== price.amountMinor) {
    throw new DomainError('invalid_amount', 'Down payment + loan must equal the price');
  }
  if (loan?.loanAccountId === assetAccountId || downPayment?.fromAccountId === assetAccountId) {
    throw new DomainError('same_account', 'The asset is paid from other accounts');
  }

  const legs: Posting[] = [posting(accountRef(assetAccountId), price)];
  if (downPayment) {
    const from = downPayment.fromAccountId
      ? accountRef(downPayment.fromAccountId)
      : systemRef('opening_balance');
    legs.push(posting(from, negate(downPayment.amount)));
  }
  if (loan) legs.push(posting(accountRef(loan.loanAccountId), negate(loan.amount), 'principal'));
  for (const fee of fees) {
    assertSameCurrency(price, fee.amount);
    assertPositive(fee.amount, 'fee');
    if (!feesCategoryId) throw new DomainError('unknown_category', 'Fees need the Fees category');
    const payer = fee.fromAccountId ?? loan?.loanAccountId;
    if (!payer) throw new DomainError('invalid_amount', 'A fee added to the loan needs a loan');
    legs.push(posting(categoryRef(feesCategoryId), fee.amount, 'fee'));
    legs.push(
      posting(accountRef(payer), negate(fee.amount), fee.fromAccountId ? null : 'principal'),
    );
  }
  return { kind: 'asset_purchase', postings: legs, fxRate: null };
}
