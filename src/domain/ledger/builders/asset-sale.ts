import { DomainError } from '../../errors';
import { type Money, assertSameCurrency, negate } from '../../money';
import { type Posting, accountRef, posting, systemRef } from '../posting';
import type { TransactionDraft } from '../transaction';

export type AssetSaleInput = {
  readonly assetAccountId: string;
  /** Where the money went; null when nothing came in (written off, given away). */
  readonly intoAccountId: string | null;
  /** The asset's value before the sale (its balance). */
  readonly value: Money;
  /** What came in; 0 with no account. */
  readonly received: Money;
};

/**
 * Flow 5 G · Sell / close: Into +received · Asset −value · Unrealized G/L (value − received). The
 * difference is recorded like a revaluation: never in Net balance. The asset ends at 0.
 */
export function buildAssetSale({
  assetAccountId,
  intoAccountId,
  value,
  received,
}: AssetSaleInput): TransactionDraft {
  assertSameCurrency(value, received);
  if (received.amountMinor < 0) {
    throw new DomainError('invalid_amount', 'What came in is 0 or more');
  }
  if (received.amountMinor > 0 && !intoAccountId) {
    throw new DomainError('unknown_account', 'Choose where the money went');
  }
  if (intoAccountId === assetAccountId) {
    throw new DomainError('same_account', 'The money goes to another account');
  }
  const legs: Posting[] = [];
  if (received.amountMinor > 0) legs.push(posting(accountRef(intoAccountId!), received));
  legs.push(posting(accountRef(assetAccountId), negate(value)));
  const difference = value.amountMinor - received.amountMinor;
  if (difference !== 0) {
    legs.push(posting(systemRef('unrealized_gain_loss'), { ...value, amountMinor: difference }));
  }
  if (legs.length < 2) throw new DomainError('invalid_amount', 'Nothing to sell');
  return { kind: 'asset_sale', postings: legs, fxRate: null };
}
