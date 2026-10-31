import { DomainError } from '@/domain/errors';
import { type Transaction, categoryRef } from '@/domain/ledger';
import type { CategoryReader, TransactionReader, TransactionWriter } from '@/domain/ports';

export type SetEntriesCategoryDeps = {
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
};

/**
 * Flow 7 F, Select → Set category: points each expense or income at `categoryId` (its fee legs stay).
 * Returns the originals for Undo.
 */
export async function setEntriesCategory(
  { categories, transactions }: SetEntriesCategoryDeps,
  ids: readonly string[],
  categoryId: string,
): Promise<Transaction[]> {
  const category = await categories.getCategory(categoryId);
  if (!category || category.type === 'movement') {
    throw new DomainError('invalid_category', `Category ${categoryId} can't hold entries`);
  }
  const originals: Transaction[] = [];
  for (const id of ids) {
    const t = await transactions.getTransaction(id);
    if (!t || t.kind !== category.type) continue;
    originals.push(t);
    await transactions.saveTransaction({
      ...t,
      postings: t.postings.map((p) =>
        p.ref.type === 'category' && p.role !== 'fee' ? { ...p, ref: categoryRef(categoryId) } : p,
      ),
    });
  }
  return originals;
}

/** Undo of setEntriesCategory. */
export async function restoreEntries(
  { transactions }: Pick<SetEntriesCategoryDeps, 'transactions'>,
  originals: readonly Transaction[],
): Promise<void> {
  for (const t of originals) await transactions.saveTransaction(t);
}
