import {
  type Category,
  SEED_CATEGORIES,
  type SeedCategory,
  type SeedLanguage,
} from '@/domain/categories';
import type { CategoryReader, CategoryWriter, IdGenerator } from '@/domain/ports';

export type SeedDefaultCategoriesDeps = {
  categories: CategoryReader & CategoryWriter;
  ids: IdGenerator;
};

export type SeedDefaultCategoriesInput = {
  /** Names are created in the setup language; seeded categories are normal, renamable ones. */
  language: SeedLanguage;
  /** Seed keys the user unchecked in setup (Flow 1). Built-ins are always created. */
  skip?: readonly string[];
};

/**
 * R2/R11: creates the default categories. Safe to run again: anything that already exists
 * (same built-in, or same name) is reused, not duplicated.
 */
export async function seedDefaultCategories(
  { categories, ids }: SeedDefaultCategoriesDeps,
  { language, skip = [] }: SeedDefaultCategoriesInput,
): Promise<{ created: Category[] }> {
  const skipped = new Set(skip);
  const idByKey = new Map<string, string>();
  const created: Category[] = [];

  for (const [sortOrder, seed] of SEED_CATEGORIES.entries()) {
    if (
      !seed.builtIn &&
      (skipped.has(seed.key) || (seed.parentKey && skipped.has(seed.parentKey)))
    ) {
      continue;
    }
    const existing = await findExisting(categories, seed, language);
    if (existing) {
      idByKey.set(seed.key, existing.id);
      continue;
    }

    const category: Category = {
      id: ids.next(),
      name: seed.names[language],
      type: seed.type,
      parentId: seed.parentKey ? (idByKey.get(seed.parentKey) ?? null) : null,
      icon: seed.icon,
      color: seed.color,
      hidden: false,
      sortOrder,
      builtIn: seed.builtIn ?? null,
      seedKey: seed.key,
    };
    await categories.saveCategory(category);
    idByKey.set(seed.key, category.id);
    created.push(category);
  }

  return { created };
}

function findExisting(categories: CategoryReader, seed: SeedCategory, language: SeedLanguage) {
  return seed.builtIn
    ? categories.getBuiltInCategory(seed.builtIn)
    : categories.findCategoryByName(seed.names[language]);
}
