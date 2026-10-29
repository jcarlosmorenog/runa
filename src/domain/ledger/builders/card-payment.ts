import type { TransactionDraft } from '../transaction';
import { type TransferInput, buildTransfer } from './transfer';

/** S7: From −amount · Card +amount (debt goes down). Same postings as a transfer, own kind. */
export function buildCardPayment(input: TransferInput): TransactionDraft {
  return { ...buildTransfer(input), kind: 'card_payment' };
}
