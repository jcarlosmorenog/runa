import { DomainError } from '../../errors';
import { type Money, assertPositive, assertSameCurrency, negate } from '../../money';
import { type Posting, accountRef, categoryRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type InvestmentBuyInput = {
  readonly investmentAccountId: string;
  /** null = the account's own cash pays (cash becomes shares; the balance doesn't move). */
  readonly fromAccountId: string | null;
  /** quantity × price. */
  readonly cost: Money;
  readonly fee: Money | null;
  /** The built-in Fees category; required with a fee. */
  readonly feesCategoryId: string | null;
  /** The shares already held, repriced at the buy price (0 when none or the same price). */
  readonly revaluation: Money;
};

/**
 * S5: Wise −1,800 · Brokerage +1,800 (holding NVDA × 10). Not spending. From the account's own
 * cash: Brokerage −cost · Brokerage +cost. A fee is spending in Fees; the shares already held
 * move to the new price through Unrealized G/L (never in Net balance).
 */
export function buildInvestmentBuy({
  investmentAccountId,
  fromAccountId,
  cost,
  fee,
  feesCategoryId,
  revaluation,
}: InvestmentBuyInput): TransactionDraft {
  assertPositive(cost, 'cost');
  if (fromAccountId === investmentAccountId) {
    throw new DomainError('same_account', 'Pay from the account’s cash or another account');
  }
  const payer = accountRef(fromAccountId ?? investmentAccountId);
  const legs: Posting[] = [
    posting(payer, negate(cost)),
    posting(accountRef(investmentAccountId), cost),
  ];
  if (fee && fee.amountMinor !== 0) {
    assertSameCurrency(cost, fee);
    assertPositive(fee, 'fee');
    if (!feesCategoryId) throw new DomainError('unknown_category', 'Fees need the Fees category');
    legs.push(posting(categoryRef(feesCategoryId), fee, 'fee'), posting(payer, negate(fee)));
  }
  if (revaluation.amountMinor !== 0) {
    assertSameCurrency(cost, revaluation);
    legs.push(
      posting(accountRef(investmentAccountId), revaluation),
      posting(systemRef('unrealized_gain_loss'), negate(revaluation)),
    );
  }
  return { kind: 'investment_buy', postings: legs, fxRate: null };
}
