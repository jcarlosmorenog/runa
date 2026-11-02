import { DomainError } from '../../errors';
import { type Money, assertPositive, assertSameCurrency, negate } from '../../money';
import { type Posting, accountRef, categoryRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type InvestmentSellInput = {
  readonly investmentAccountId: string;
  /** null = the proceeds stay as cash in the account. */
  readonly toAccountId: string | null;
  /** quantity × price. */
  readonly proceeds: Money;
  readonly fee: Money | null;
  /** The built-in Fees category; required with a fee. */
  readonly feesCategoryId: string | null;
  /** The holding moved to the sale price, net of what leaves (tradeRevaluation). */
  readonly revaluation: Money;
};

/**
 * Flow 5 F · Sell: Brokerage −proceeds · receiver +proceeds (the account's own cash or another
 * account), and Brokerage ±Δ · Unrealized G/L ∓Δ (the holding at the sale price). Not income;
 * the realized gain is read from the trades. A fee is spending in Fees.
 */
export function buildInvestmentSell({
  investmentAccountId,
  toAccountId,
  proceeds,
  fee,
  feesCategoryId,
  revaluation,
}: InvestmentSellInput): TransactionDraft {
  assertPositive(proceeds, 'proceeds');
  if (toAccountId === investmentAccountId) {
    throw new DomainError('same_account', 'Receive in the account’s cash or another account');
  }
  const investment = accountRef(investmentAccountId);
  const receiver = accountRef(toAccountId ?? investmentAccountId);
  // Proceeds first: the row reads From (the investment) and To (the receiver) from these two.
  const legs: Posting[] = [posting(investment, negate(proceeds)), posting(receiver, proceeds)];
  if (revaluation.amountMinor !== 0) {
    assertSameCurrency(proceeds, revaluation);
    legs.push(
      posting(investment, revaluation),
      posting(systemRef('unrealized_gain_loss'), negate(revaluation)),
    );
  }
  if (fee && fee.amountMinor !== 0) {
    assertSameCurrency(proceeds, fee);
    assertPositive(fee, 'fee');
    if (!feesCategoryId) throw new DomainError('unknown_category', 'Fees need the Fees category');
    legs.push(posting(categoryRef(feesCategoryId), fee, 'fee'), posting(receiver, negate(fee)));
  }
  return { kind: 'investment_sell', postings: legs, fxRate: null };
}
