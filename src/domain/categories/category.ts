import { DomainError } from '../errors';

export const CATEGORY_TYPES = ['expense', 'income', 'movement'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

/** Always-present categories (R11): can't be renamed, hidden, deleted or retyped (Flow 7 E). */
export const BUILT_IN_CATEGORIES = ['fees', 'interest', 'balance_adjustment'] as const;
export type BuiltInCategory = (typeof BUILT_IN_CATEGORIES)[number];

/**
 * Why money moved. Expense and income categories get postings; movement categories are
 * labels on transfers only and are never posted.
 */
export type Category = {
  readonly id: string;
  readonly name: string;
  readonly type: CategoryType;
  /** One level of subcategories only. */
  readonly parentId: string | null;
  /** Lucide icon name (ADR-0002). */
  readonly icon: string;
  /** Color token key from ui/tokens, never a literal color. */
  readonly color: string;
  readonly hidden: boolean;
  readonly sortOrder: number;
  readonly builtIn: BuiltInCategory | null;
  /**
   * The R11 seed it came from (`transfer`, `card_payment`…), null for the user's own. Survives
   * renames, so the default movement label can still be found (Flow 3 rules).
   */
  readonly seedKey: string | null;
};

export const CATEGORY_NAME_MAX_LENGTH = 30;

/** Flow 7 B: name required, trimmed, max 30 characters. */
export function categoryName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0) throw new DomainError('invalid_name', 'Category name is required');
  if ([...name].length > CATEGORY_NAME_MAX_LENGTH) {
    throw new DomainError(
      'invalid_name',
      `Category name must be at most ${CATEGORY_NAME_MAX_LENGTH} characters`,
    );
  }
  return name;
}

/** Comparison key for R9 uniqueness: case-insensitive, trimmed, across all types. */
export function categoryNameKey(name: string): string {
  return name.trim().normalize('NFC').toLowerCase();
}
