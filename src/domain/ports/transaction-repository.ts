import type { Transaction } from '../ledger/transaction';

export interface TransactionReader {
  getTransaction(id: string): Promise<Transaction | null>;
  /** Entries using any of these categories: postings, or a transfer's movement label. */
  countCategoryUses(categoryIds: readonly string[]): Promise<number>;
  /** Live transactions with a posting on this account, oldest first. */
  accountTransactions(accountId: string): Promise<Transaction[]>;
  /** Every live transaction, oldest first (Export, sync). */
  allTransactions(): Promise<Transaction[]>;
  /** Live occurrences of a series, oldest first. */
  seriesTransactions(scheduleId: string): Promise<Transaction[]>;
}

/** What a category reassignment changed, so it can be undone. */
export type CategoryMoves = {
  readonly postings: readonly { transactionId: string; line: number; categoryId: string }[];
  readonly labels: readonly { transactionId: string; categoryId: string }[];
};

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
  /** Points every posting and movement label on `fromIds` at `toId` (Flow 7 D, Move entries to…). */
  reassignCategories(fromIds: readonly string[], toId: string): Promise<CategoryMoves>;
  /** Undo of a reassignment: each posting and label back to its own category. */
  restoreCategoryMoves(moves: CategoryMoves): Promise<void>;
}
