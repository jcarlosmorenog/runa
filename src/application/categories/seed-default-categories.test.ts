import { SEED_CATEGORIES, type SeedLanguage } from '@/domain/categories';
import { createInMemoryRepositories } from '@/testing/fakes/in-memory-repositories';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { seedDefaultCategories } from './seed-default-categories';

const stores = {
  'in-memory': () => createInMemoryRepositories().categories,
  SQLite: () => createSqliteTestRepositories().categories,
};

describe.each(Object.entries(stores))('seedDefaultCategories (%s)', (_name, createStore) => {
  const run = (language: SeedLanguage = 'en') => {
    const categories = createStore();
    const result = seedDefaultCategories(
      { categories, ids: new SequentialIds('cat') },
      { language },
    );
    return { categories, result };
  };

  test('creates the R11 seed list with its subcategories', async () => {
    const { categories, result } = run();
    expect((await result).created).toHaveLength(SEED_CATEGORIES.length);

    const names = async (type: 'expense' | 'income' | 'movement') =>
      (await categories.listCategories({ type })).map((c) => c.name);
    expect(await names('expense')).toEqual([
      'Food',
      'Groceries',
      'Supermarket',
      'Market',
      'Fresh food',
      'Cars',
      'Housing',
      'Services',
      'Clothes',
      'Shopping',
      'Fees',
      'Interest',
    ]);
    expect(await names('income')).toEqual([
      'Salary',
      'Freelance',
      'Refunds',
      'Interest earned',
      'Other income',
    ]);
    expect(await names('movement')).toEqual([
      'Transfer',
      'Card payment',
      'Currency exchange',
      'Balance Adjustment',
    ]);

    const groceries = await categories.findCategoryByName('Groceries');
    expect((await categories.findCategoryByName('Supermarket'))?.parentId).toBe(groceries?.id);
  });

  test('marks the three built-ins', async () => {
    const { categories, result } = run();
    await result;
    for (const key of ['fees', 'interest', 'balance_adjustment'] as const) {
      expect((await categories.getBuiltInCategory(key))?.builtIn).toBe(key);
    }
  });

  test('uses the setup language for names', async () => {
    const { categories, result } = run('es-MX');
    await result;
    expect(await categories.findCategoryByName('Despensa')).not.toBeNull();
    expect(await categories.findCategoryByName('Comisiones')).not.toBeNull();
    expect(await categories.findCategoryByName('Groceries')).toBeNull();
  });

  test('skips unchecked seeds and their subcategories, never built-ins', async () => {
    const categories = createStore();
    await seedDefaultCategories(
      { categories, ids: new SequentialIds('cat') },
      { language: 'en', skip: ['groceries', 'salary', 'fees'] },
    );
    expect(await categories.findCategoryByName('Groceries')).toBeNull();
    expect(await categories.findCategoryByName('Supermarket')).toBeNull();
    expect(await categories.findCategoryByName('Salary')).toBeNull();
    expect(await categories.getBuiltInCategory('fees')).not.toBeNull();
  });

  test('running it twice creates nothing new', async () => {
    const categories = createStore();
    await seedDefaultCategories({ categories, ids: new SequentialIds('a') }, { language: 'en' });
    const second = await seedDefaultCategories(
      { categories, ids: new SequentialIds('b') },
      { language: 'en' },
    );
    expect(second.created).toEqual([]);
    expect(await categories.listCategories({ includeHidden: true })).toHaveLength(
      SEED_CATEGORIES.length,
    );
  });
});
