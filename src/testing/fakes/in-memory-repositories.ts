import type { Account } from '@/domain/accounts';
import {
  type BuiltInCategory,
  type Category,
  type CategoryType,
  categoryNameKey,
} from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import { type Transaction, assertBalanced } from '@/domain/ledger';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';

const bySortOrderThen =
  <T extends { sortOrder: number }>(key: (item: T) => string) =>
  (a: T, b: T) =>
    a.sortOrder - b.sortOrder || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export class InMemoryAccountRepository implements AccountReader, AccountWriter {
  private readonly rows = new Map<string, Account>();

  async getAccount(id: string) {
    return this.rows.get(id) ?? null;
  }

  async listAccounts({ includeArchived = false } = {}) {
    return [...this.rows.values()]
      .filter((a) => includeArchived || !a.archived)
      .sort(bySortOrderThen((a) => a.name));
  }

  async saveAccount(account: Account) {
    this.rows.set(account.id, account);
  }
}

export class InMemoryCategoryRepository implements CategoryReader, CategoryWriter {
  private readonly rows = new Map<string, Category>();

  async getCategory(id: string) {
    return this.rows.get(id) ?? null;
  }

  async listCategories(options: { type?: CategoryType; includeHidden?: boolean } = {}) {
    return [...this.rows.values()]
      .filter(
        (c) => (!options.type || c.type === options.type) && (options.includeHidden || !c.hidden),
      )
      .sort(bySortOrderThen((c) => categoryNameKey(c.name)));
  }

  async findCategoryByName(name: string) {
    const key = categoryNameKey(name);
    return [...this.rows.values()].find((c) => categoryNameKey(c.name) === key) ?? null;
  }

  async getBuiltInCategory(key: BuiltInCategory) {
    return [...this.rows.values()].find((c) => c.builtIn === key) ?? null;
  }

  async saveCategory(category: Category) {
    const clash = await this.findCategoryByName(category.name);
    if (clash && clash.id !== category.id) {
      throw new DomainError('duplicate_name', `A category named "${category.name}" already exists`);
    }
    this.rows.set(category.id, category);
  }
}

export class InMemoryTransactionRepository implements TransactionReader, TransactionWriter {
  private readonly rows = new Map<string, Transaction>();
  private readonly deleted = new Set<string>();
  private lastSeq = 0;

  async getTransaction(id: string) {
    return this.deleted.has(id) ? null : (this.rows.get(id) ?? null);
  }

  async deleteTransaction(id: string) {
    if (this.rows.has(id)) this.deleted.add(id);
  }

  async restoreTransaction(id: string) {
    this.deleted.delete(id);
  }

  async saveTransaction(transaction: Transaction) {
    assertBalanced(transaction.postings);
    const seq = this.rows.get(transaction.id)?.seq ?? transaction.seq ?? this.lastSeq + 1;
    this.lastSeq = Math.max(this.lastSeq, seq);
    const stored = { ...transaction, seq };
    this.rows.set(transaction.id, stored);
    return stored;
  }
}

export function createInMemoryRepositories() {
  return {
    accounts: new InMemoryAccountRepository(),
    categories: new InMemoryCategoryRepository(),
    transactions: new InMemoryTransactionRepository(),
  };
}
