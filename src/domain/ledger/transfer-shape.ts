import type { Account } from '../accounts/account';

/** Flow 3: one Transfer tab, three shapes, picked by the two accounts. */
export type TransferShape = 'transfer' | 'card_payment' | 'exchange';

export function transferShape(from: Account, to: Account): TransferShape {
  if (from.currency !== to.currency) return 'exchange';
  if (to.type === 'credit_card') return 'card_payment';
  return 'transfer';
}

/** The seed key of each shape's automatic movement label (R11 Movements). */
export const DEFAULT_LABEL_SEED: Readonly<Record<TransferShape, string>> = {
  transfer: 'transfer',
  card_payment: 'card_payment',
  exchange: 'currency_exchange',
};
