import { DomainError } from '../../errors';
import {
  type Money,
  add,
  assertPositive,
  assertSameCurrency,
  deriveRate,
  negate,
} from '../../money';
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
  /** The holding moved to the buy price, net of the cost (tradeRevaluation). */
  readonly revaluation: Money;
  /**
   * A payer in another currency: what left it (Flow 3 C "You send"). It becomes cost + fee in
   * the investment's currency through FX Conversion.
   */
  readonly sent?: Money | null;
};

/**
 * S5: Wise −1,800 · Brokerage +1,800 (holding NVDA × 10). Not spending. From the account's own
 * cash: Brokerage −cost · Brokerage +cost. A fee is spending in Fees; the shares already held
 * move to the new price through Unrealized G/L (never in Net balance). Paid in another currency:
 * MXN Bank −sent · FX +sent · FX −(cost + fee) · Brokerage +cost · Fees +fee (rate derived).
 */
export function buildInvestmentBuy({
  investmentAccountId,
  fromAccountId,
  cost,
  fee,
  feesCategoryId,
  revaluation,
  sent,
}: InvestmentBuyInput): TransactionDraft {
  assertPositive(cost, 'cost');
  if (fromAccountId === investmentAccountId) {
    throw new DomainError('same_account', 'Pay from the account’s cash or another account');
  }
  if (sent && sent.currency !== cost.currency) {
    if (!fromAccountId) throw new DomainError('currency_mismatch', 'Cash in the account pays');
    return foreignBuy({
      investmentAccountId,
      fromAccountId,
      cost,
      fee,
      feesCategoryId,
      revaluation,
      sent,
    });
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

/** The payer is in another currency: the money crosses FX Conversion, fee included. */
function foreignBuy({
  investmentAccountId,
  fromAccountId,
  cost,
  fee,
  feesCategoryId,
  revaluation,
  sent,
}: InvestmentBuyInput & { fromAccountId: string; sent: Money }): TransactionDraft {
  assertPositive(sent, 'sent');
  const paid = fee && fee.amountMinor !== 0 ? fee : null;
  const received = paid ? add(cost, paid) : cost;
  const fx = systemRef('fx_conversion');
  const legs: Posting[] = [
    posting(accountRef(fromAccountId), negate(sent)),
    posting(accountRef(investmentAccountId), cost),
    posting(fx, sent),
    posting(fx, negate(received)),
  ];
  if (paid) {
    assertPositive(paid, 'fee');
    if (!feesCategoryId) throw new DomainError('unknown_category', 'Fees need the Fees category');
    legs.push(posting(categoryRef(feesCategoryId), paid, 'fee'));
  }
  if (revaluation.amountMinor !== 0) {
    assertSameCurrency(cost, revaluation);
    legs.push(
      posting(accountRef(investmentAccountId), revaluation),
      posting(systemRef('unrealized_gain_loss'), negate(revaluation)),
    );
  }
  return { kind: 'investment_buy', postings: legs, fxRate: deriveRate(sent, received) };
}
