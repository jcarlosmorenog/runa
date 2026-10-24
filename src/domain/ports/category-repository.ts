import type { BuiltInCategory, Category, CategoryType } from '../categories/category';

export interface CategoryReader {
  getCategory(id: string): Promise<Category | null>;
  /** Ordered by sortOrder, then name. Hidden categories only when asked. */
  listCategories(options?: { type?: CategoryType; includeHidden?: boolean }): Promise<Category[]>;
  /** Case-insensitive, trimmed, across all types (R9). */
  findCategoryByName(name: string): Promise<Category | null>;
  getBuiltInCategory(key: BuiltInCategory): Promise<Category | null>;
}

export interface CategoryWriter {
  /** Insert or update by id. Throws DomainError `duplicate_name` if another category has the name. */
  saveCategory(category: Category): Promise<void>;
}
