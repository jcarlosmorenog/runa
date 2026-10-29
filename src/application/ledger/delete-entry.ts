import type { TransactionWriter } from '@/domain/ports';

/** Swipe or long-press Delete: removed at once, with Undo for 5 s (Flow 2 design decisions). */
export function deleteEntry({ transactions }: { transactions: TransactionWriter }, id: string) {
  return transactions.deleteTransaction(id);
}

/** Undo of a delete: the same transaction returns with its number. */
export function restoreEntry({ transactions }: { transactions: TransactionWriter }, id: string) {
  return transactions.restoreTransaction(id);
}
