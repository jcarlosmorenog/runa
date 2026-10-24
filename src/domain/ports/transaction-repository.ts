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
}
