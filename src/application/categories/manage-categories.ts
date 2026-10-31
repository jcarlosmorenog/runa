import { type Category, type CategoryType, categoryName } from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import type {
  CategoryMoves,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';

export type ManageCategoriesDeps = {
  categories: CategoryReader & CategoryWriter;
  transactions: TransactionReader & TransactionWriter;
  ids: IdGenerator;
};

/** Flow 7 B form fields. */
export type CategoryInput = {
  name: string;
  type: CategoryType;
  /** One level only; never for movements. */
  parentId: string | null;
  /** Lucide name. */
  icon: string;
  /** Category color token key. */
  color: string;
};

/** Creates a category at the end of its list (R9: name unique across types). */
export async function createCategory(
  { categories, ids }: ManageCategoriesDeps,
  input: CategoryInput,
): Promise<Category> {
  const name = categoryName(input.name);
  await checkParent(categories, input.type, input.parentId, null);
  const all = await categories.listCategories({ includeHidden: true });
  const category: Category = {
    id: ids.next(),
    name,
    type: input.type,
    parentId: input.parentId,
    icon: input.icon,
    color: input.color,
    hidden: false,
    sortOrder: Math.max(-1, ...all.map((c) => c.sortOrder)) + 1,
    builtIn: null,
    seedKey: null,
  };
  await categories.saveCategory(category);
  return category;
}

/**
 * Saves an edit (Flow 7 B). Built-ins change icon and color only (E). The type changes only while
 * nothing uses the category or its subcategories, and they follow it.
 */
export async function updateCategory(
  { categories, transactions }: ManageCategoriesDeps,
  id: string,
  input: Omit<CategoryInput, 'parentId'> & { parentId?: string | null },
): Promise<Category> {
  const current = await categories.getCategory(id);
  if (!current) throw new DomainError('unknown_category', `No category ${id}`);
  const children = await childrenOf(categories, id);

  if (current.builtIn) {
    if (categoryName(input.name) !== current.name || input.type !== current.type) {
      throw new DomainError('built_in_locked', 'Built-in categories keep their name and type');
    }
    const updated = { ...current, icon: input.icon, color: input.color };
    await categories.saveCategory(updated);
    return updated;
  }

  const parentId = input.parentId === undefined ? current.parentId : input.parentId;
  if (input.type !== current.type) {
    const uses = await transactions.countCategoryUses([id, ...children.map((c) => c.id)]);
    if (uses > 0) throw new DomainError('type_locked', `Used in ${uses} entries`);
  }
  if (parentId !== null && children.length > 0) {
    throw new DomainError('invalid_parent', 'A category with subcategories stays top-level');
  }
  await checkParent(categories, input.type, parentId, id);

  const updated: Category = {
    ...current,
    name: categoryName(input.name),
    type: input.type,
    parentId,
    icon: input.icon,
    color: input.color,
  };
  await categories.saveCategory(updated);
  for (const child of children.filter((c) => c.type !== input.type)) {
    await categories.saveCategory({ ...child, type: input.type });
  }
  return updated;
}

/** Hide / Unhide (Flow 7 D): never changes entries; a parent takes its subcategories along. */
export async function setCategoryHidden(
  { categories }: ManageCategoriesDeps,
  id: string,
  hidden: boolean,
): Promise<void> {
  const current = await categories.getCategory(id);
  if (!current) throw new DomainError('unknown_category', `No category ${id}`);
  if (current.builtIn) throw new DomainError('built_in_locked', 'Built-in categories stay visible');
  for (const category of [current, ...(await childrenOf(categories, id))]) {
    await categories.saveCategory({ ...category, hidden });
  }
}

/** What a delete did, so Undo (5 s) can put everything back. */
export type CategoryDeletion = {
  readonly categoryIds: readonly string[];
  readonly moves: CategoryMoves | null;
};

/**
 * Delete (R10, Flow 7 D). Its subcategories go with it. With `moveTo` the entries move there first;
 * without, they stay linked to the deleted category and read as Uncategorized.
 */
export async function deleteCategory(
  { categories, transactions }: ManageCategoriesDeps,
  id: string,
  { moveTo }: { moveTo?: string } = {},
): Promise<CategoryDeletion> {
  const current = await categories.getCategory(id);
  if (!current) throw new DomainError('unknown_category', `No category ${id}`);
  if (current.builtIn) throw new DomainError('built_in_locked', 'Built-in categories stay');
  const ids = [id, ...(await childrenOf(categories, id)).map((c) => c.id)];

  let moves: CategoryMoves | null = null;
  if (moveTo !== undefined) {
    const target = await categories.getCategory(moveTo);
    if (!target || target.type !== current.type || ids.includes(moveTo)) {
      throw new DomainError(
        'invalid_category',
        'Entries can only move to another category of the same type',
      );
    }
    moves = await transactions.reassignCategories(ids, moveTo);
  }
  for (const categoryId of [...ids].reverse()) await categories.deleteCategory(categoryId);
  return { categoryIds: ids, moves };
}

/** Undo of deleteCategory. */
export async function restoreCategoryDeletion(
  { categories, transactions }: ManageCategoriesDeps,
  { categoryIds, moves }: CategoryDeletion,
): Promise<void> {
  for (const id of categoryIds) await categories.restoreCategory(id);
  if (moves) await transactions.restoreCategoryMoves(moves);
}

async function childrenOf(categories: CategoryReader, id: string): Promise<Category[]> {
  return (await categories.listCategories({ includeHidden: true })).filter(
    (c) => c.parentId === id,
  );
}

/** One level of subcategories, same type as the parent, never for movements (Flow 7 C). */
async function checkParent(
  categories: CategoryReader,
  type: CategoryType,
  parentId: string | null,
  selfId: string | null,
): Promise<void> {
  if (parentId === null) return;
  if (type === 'movement') {
    throw new DomainError('invalid_parent', 'Movement labels have no subcategories');
  }
  const parent = await categories.getCategory(parentId);
  if (!parent || parent.id === selfId || parent.parentId !== null || parent.type !== type) {
    throw new DomainError(
      'invalid_parent',
      'The parent must be a top-level category of the same type',
    );
  }
}

/**
 * Reorder (Flow 7 A): moves a category to `toIndex` among its siblings (same type and parent,
 * built-ins apart). The siblings keep the same sort slots, so other types don't move.
 */
export async function moveCategory(
  { categories }: ManageCategoriesDeps,
  id: string,
  toIndex: number,
): Promise<void> {
  const current = await categories.getCategory(id);
  if (!current) throw new DomainError('unknown_category', `No category ${id}`);
  const siblings = (await categories.listCategories({ includeHidden: true })).filter(
    (c) =>
      c.type === current.type &&
      c.parentId === current.parentId &&
      (c.builtIn === null) === (current.builtIn === null),
  );
  const from = siblings.findIndex((c) => c.id === id);
  const to = Math.max(0, Math.min(siblings.length - 1, toIndex));
  if (from === to) return;
  const slots = siblings.map((c) => c.sortOrder);
  const reordered = [...siblings];
  reordered.splice(to, 0, ...reordered.splice(from, 1));
  for (const [index, category] of reordered.entries()) {
    if (category.sortOrder !== slots[index]) {
      await categories.saveCategory({ ...category, sortOrder: slots[index]! });
    }
  }
}
