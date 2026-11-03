import type { Account } from '@/domain/accounts';
import type { Schedule } from '@/domain/schedules';
import {
  type BuiltInCategory,
  type Category,
  type CategoryType,
  categoryNameKey,
} from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import type { DatedRate } from '@/domain/finance';
import { type Transaction, assertBalanced, categoryRef } from '@/domain/ledger';
import type {
  CategoryMoves,
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  FxRateReader,
  FxRateWriter,
  Query,
  RateKey,
  ScheduleReader,
  ScheduleWriter,
  SettingKey,
  Settings,
  SettingsReader,
  SettingsWriter,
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

  async deleteAccount(id: string) {
    this.rows.delete(id);
  }
}

export class InMemoryCategoryRepository implements CategoryReader, CategoryWriter {
  private readonly rows = new Map<string, Category>();
  private readonly deleted = new Map<string, Category>();

  async getCategory(id: string) {
    return this.rows.get(id) ?? null;
  }

  async deleteCategory(id: string) {
    const row = this.rows.get(id);
    if (!row) return;
    this.rows.delete(id);
    this.deleted.set(id, row);
  }

  async restoreCategory(id: string) {
    const row = this.deleted.get(id);
    if (!row) return;
    const clash = await this.findCategoryByName(row.name);
    if (clash)
      throw new DomainError('duplicate_name', `A category named "${row.name}" already exists`);
    this.deleted.delete(id);
    this.rows.set(id, row);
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

  async countCategoryUses(categoryIds: readonly string[]) {
    const ids = new Set(categoryIds);
    return [...this.rows.values()].filter(
      (t) =>
        !this.deleted.has(t.id) &&
        ((t.labelCategoryId !== null && ids.has(t.labelCategoryId)) ||
          t.postings.some((p) => p.ref.type === 'category' && ids.has(p.ref.id))),
    ).length;
  }

  async accountTransactions(accountId: string) {
    return [...this.rows.values()]
      .filter(
        (t) =>
          !this.deleted.has(t.id) &&
          t.postings.some((p) => p.ref.type === 'account' && p.ref.id === accountId),
      )
      .sort((a, b) => a.occurredAt - b.occurredAt || (a.seq ?? 0) - (b.seq ?? 0));
  }

  async allTransactions() {
    return [...this.rows.values()]
      .filter((t) => !this.deleted.has(t.id))
      .sort((a, b) => a.occurredAt - b.occurredAt || (a.seq ?? 0) - (b.seq ?? 0));
  }

  async seriesTransactions(scheduleId: string) {
    return [...this.rows.values()]
      .filter((t) => !this.deleted.has(t.id) && t.scheduleId === scheduleId)
      .sort((a, b) => a.occurredAt - b.occurredAt || (a.seq ?? 0) - (b.seq ?? 0));
  }

  async reassignCategories(fromIds: readonly string[], toId: string): Promise<CategoryMoves> {
    const ids = new Set(fromIds);
    const moves: {
      postings: CategoryMoves['postings'][number][];
      labels: CategoryMoves['labels'][number][];
    } = {
      postings: [],
      labels: [],
    };
    for (const t of this.rows.values()) {
      const postings = t.postings.map((p, line) => {
        if (p.ref.type !== 'category' || !ids.has(p.ref.id)) return p;
        moves.postings.push({ transactionId: t.id, line, categoryId: p.ref.id });
        return { ...p, ref: categoryRef(toId) };
      });
      const moveLabel = t.labelCategoryId !== null && ids.has(t.labelCategoryId);
      if (moveLabel) moves.labels.push({ transactionId: t.id, categoryId: t.labelCategoryId! });
      this.rows.set(t.id, {
        ...t,
        postings,
        labelCategoryId: moveLabel ? toId : t.labelCategoryId,
      });
    }
    return moves;
  }

  async restoreCategoryMoves(moves: CategoryMoves) {
    for (const move of moves.postings) {
      const t = this.rows.get(move.transactionId);
      if (!t) continue;
      const postings = t.postings.map((p, line) =>
        line === move.line ? { ...p, ref: categoryRef(move.categoryId) } : p,
      );
      this.rows.set(t.id, { ...t, postings });
    }
    for (const move of moves.labels) {
      const t = this.rows.get(move.transactionId);
      if (t) this.rows.set(t.id, { ...t, labelCategoryId: move.categoryId });
    }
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

export class InMemorySettingsRepository implements SettingsReader, SettingsWriter {
  private readonly values = new Map<SettingKey, unknown>();
  private readonly listeners = new Set<() => void>();

  async getSetting<K extends SettingKey>(key: K) {
    return (this.values.get(key) as Settings[K] | undefined) ?? null;
  }

  setting<K extends SettingKey>(key: K): Query<Settings[K] | null> {
    return {
      get: () => this.getSetting(key),
      observe: (listener) => {
        const notify = () => void this.getSetting(key).then(listener);
        this.listeners.add(notify);
        return () => this.listeners.delete(notify);
      },
    };
  }

  async saveSetting<K extends SettingKey>(key: K, value: Settings[K] | null) {
    // A JSON round trip, like the SQLite row.
    if (value === null) this.values.delete(key);
    else this.values.set(key, JSON.parse(JSON.stringify(value)));
    for (const listener of [...this.listeners]) listener();
  }
}

export class InMemoryScheduleRepository implements ScheduleReader, ScheduleWriter {
  private readonly rows = new Map<string, Schedule>();

  async getSchedule(id: string) {
    return this.rows.get(id) ?? null;
  }

  async listSchedules() {
    return [...this.rows.values()];
  }

  async saveSchedule(schedule: Schedule) {
    // A JSON round trip, like the SQLite row.
    this.rows.set(schedule.id, JSON.parse(JSON.stringify(schedule)) as Schedule);
  }

  async deleteSchedule(id: string) {
    this.rows.delete(id);
  }
}

const rateKey = (r: RateKey) => `${r.date}:${r.base}:${r.quote}:${r.source}`;

export class InMemoryFxRateRepository implements FxRateReader, FxRateWriter {
  private readonly rows = new Map<string, DatedRate>();

  async listRates() {
    return [...this.rows.values()].sort(
      (a, b) => b.date.localeCompare(a.date) || b.source.localeCompare(a.source),
    );
  }

  async saveRate(rate: DatedRate) {
    this.rows.set(rateKey(rate), { ...rate });
  }

  async deleteRate(key: RateKey) {
    this.rows.delete(rateKey(key));
  }
}

export function createInMemoryRepositories() {
  return {
    rates: new InMemoryFxRateRepository(),
    schedules: new InMemoryScheduleRepository(),
    settings: new InMemorySettingsRepository(),
    accounts: new InMemoryAccountRepository(),
    categories: new InMemoryCategoryRepository(),
    transactions: new InMemoryTransactionRepository(),
  };
}
