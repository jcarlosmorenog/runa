import { and, asc, eq, isNull } from 'drizzle-orm';

import {
  type BuiltInCategory,
  type Category,
  type CategoryType,
  categoryNameKey,
} from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import type { CategoryReader, CategoryWriter, Clock } from '@/domain/ports';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { categories } from '../schema';
import { isUniqueViolation } from '../sqlite-errors';

type CategoryRow = typeof categories.$inferSelect;

export function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    parentId: row.parentId,
    icon: row.icon,
    color: row.color,
    hidden: row.hidden,
    sortOrder: row.sortOrder,
    builtIn: row.builtIn,
    seedKey: row.seedKey,
  };
}

const notDeleted = isNull(categories.deletedAt);

export class SqliteCategoryRepository implements CategoryReader, CategoryWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async getCategory(id: string): Promise<Category | null> {
    return this.findOne(eq(categories.id, id));
  }

  async listCategories(
    options: { type?: CategoryType; includeHidden?: boolean } = {},
  ): Promise<Category[]> {
    return this.db
      .select()
      .from(categories)
      .where(
        and(
          notDeleted,
          options.type ? eq(categories.type, options.type) : undefined,
          options.includeHidden ? undefined : eq(categories.hidden, false),
        ),
      )
      .orderBy(asc(categories.sortOrder), asc(categories.nameKey))
      .all()
      .map(toCategory);
  }

  async findCategoryByName(name: string): Promise<Category | null> {
    return this.findOne(eq(categories.nameKey, categoryNameKey(name)));
  }

  async getBuiltInCategory(key: BuiltInCategory): Promise<Category | null> {
    return this.findOne(eq(categories.builtIn, key));
  }

  async saveCategory({ id, ...fields }: Category): Promise<void> {
    const now = this.clock.now();
    const values = { ...fields, nameKey: categoryNameKey(fields.name) };
    try {
      this.db.transaction((tx) => {
        tx.insert(categories)
          .values({ id, ...values, createdAt: now, updatedAt: now })
          .onConflictDoUpdate({ target: categories.id, set: { ...values, updatedAt: now } })
          .run();
        recordChange(tx, 'category', id, 'upsert', now);
      });
    } catch (error) {
      if (isUniqueViolation(error, 'categories.name_key')) {
        throw new DomainError('duplicate_name', `A category named "${fields.name}" already exists`);
      }
      throw error;
    }
    this.changes.notify();
  }

  async deleteCategory(id: string): Promise<void> {
    this.setDeleted(id, this.clock.now());
  }

  async restoreCategory(id: string): Promise<void> {
    try {
      this.setDeleted(id, null);
    } catch (error) {
      if (isUniqueViolation(error, 'categories.name_key')) {
        throw new DomainError('duplicate_name', 'Another category already has this name');
      }
      throw error;
    }
  }

  private setDeleted(id: string, deletedAt: number | null): void {
    const now = this.clock.now();
    const changed = this.db.transaction((tx) => {
      const row = tx
        .select({ deletedAt: categories.deletedAt })
        .from(categories)
        .where(eq(categories.id, id))
        .get();
      if (!row || (row.deletedAt === null) === (deletedAt === null)) return false;
      tx.update(categories).set({ deletedAt, updatedAt: now }).where(eq(categories.id, id)).run();
      recordChange(tx, 'category', id, deletedAt === null ? 'upsert' : 'delete', now);
      return true;
    });
    if (changed) this.changes.notify();
  }

  private findOne(condition: ReturnType<typeof eq>): Category | null {
    const row = this.db.select().from(categories).where(and(condition, notDeleted)).get();
    return row ? toCategory(row) : null;
  }
}
