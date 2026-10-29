import type { Transaction } from '../ledger/transaction';

export interface TransactionReader {
  getTransaction(id: string): Promise<Transaction | null>;
}

export interface TransactionWriter {
  /**
   * Insert or update by id, replacing all postings. Assigns `seq` on first save and returns the
   * stored transaction. Throws DomainError `unbalanced` if postings don't balance per currency.
   */
  saveTransaction(transaction: Transaction): Promise<Transaction>;
  /** Soft delete: it disappears everywhere but keeps its seq. Unknown ids are ignored. */
  deleteTransaction(id: string): Promise<void>;
  /** Undo a delete: the same transaction comes back, same seq (Flow 2 design decisions). */
  restoreTransaction(id: string): Promise<void>;
}
