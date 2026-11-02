import { buildTransaction } from '@/domain/ledger';
import { createInMemoryRepositories } from '@/testing/fakes/in-memory-repositories';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aTransaction,
  mxn,
} from '@/testing/fixtures';

import {
  type CategoryInput,
  createCategory,
  deleteCategory,
  moveCategory,
  restoreCategoryDeletion,
  setCategoryHidden,
  updateCategory,
} from './manage-categories';

async function setup() {
  const repos = createInMemoryRepositories();
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
  const deps = { ...repos, ids: new SequentialIds('cat') };
  const create = (input: Partial<CategoryInput> = {}) =>
    createCategory(deps, {
      name: 'Groceries',
      type: 'expense',
      parentId: null,
      icon: 'shopping-cart',
      color: 'green',
      ...input,
    });
  const spendOn = (categoryId: string, id = `t-${categoryId}`) =>
    repos.transactions.saveTransaction(
      aTransaction(
        buildTransaction('expense', { accountId: ACCOUNTS.bbva, categoryId, amount: mxn(100) }),
        { id },
      ),
    );
  return { deps, repos, create, spendOn };
}

describe('createCategory (Flow 7 B)', () => {
  test('trims the name and appends to the list', async () => {
    const { create } = await setup();
    const created = await create({ name: '  Groceries ' });
    expect(created).toMatchObject({
      name: 'Groceries',
      sortOrder: 11,
      builtIn: null,
      seedKey: null,
    });
  });

  test('a subcategory needs a top-level parent of the same type', async () => {
    const { create } = await setup();
    const groceries = await create();
    const supermarket = await create({ name: 'Supermarket', parentId: groceries.id });
    expect(supermarket.parentId).toBe(groceries.id);

    await expect(create({ name: 'Deep', parentId: supermarket.id })).rejects.toMatchObject({
      code: 'invalid_parent',
    });
    await expect(
      create({ name: 'Bonus', type: 'income', parentId: groceries.id }),
    ).rejects.toMatchObject({ code: 'invalid_parent' });
    await expect(
      create({ name: 'Savings', type: 'movement', parentId: groceries.id }),
    ).rejects.toMatchObject({ code: 'invalid_parent' });
  });

  test('names are unique across types (R9)', async () => {
    const { create } = await setup();
    await expect(create({ name: 'SALARY' })).rejects.toMatchObject({ code: 'duplicate_name' });
  });
});

describe('updateCategory', () => {
  test('renames and recolors', async () => {
    const { deps } = await setup();
    const saved = await updateCategory(deps, CATEGORIES.food, {
      name: 'Comida',
      type: 'expense',
      icon: 'pizza',
      color: 'pink',
    });
    expect(saved).toMatchObject({ name: 'Comida', icon: 'pizza', color: 'pink' });
  });

  test('the type is locked once used, free while unused', async () => {
    const { deps, create, spendOn } = await setup();
    await spendOn(CATEGORIES.food);
    await expect(
      updateCategory(deps, CATEGORIES.food, {
        name: 'Food',
        type: 'income',
        icon: 'utensils',
        color: 'orange',
      }),
    ).rejects.toMatchObject({ code: 'type_locked' });

    const fresh = await create({ name: 'Gifts' });
    expect((await updateCategory(deps, fresh.id, { ...fresh, type: 'income' })).type).toBe(
      'income',
    );
  });

  test('built-ins change only icon and color (Flow 7 E)', async () => {
    const { deps } = await setup();
    const fees = (await deps.categories.getCategory(CATEGORIES.fees))!;
    expect((await updateCategory(deps, fees.id, { ...fees, color: 'blue' })).color).toBe('blue');
    await expect(updateCategory(deps, fees.id, { ...fees, name: 'Charges' })).rejects.toMatchObject(
      {
        code: 'built_in_locked',
      },
    );
  });
});

describe('setCategoryHidden', () => {
  test('hiding a parent hides its subcategories; built-ins stay visible', async () => {
    const { deps, create } = await setup();
    const groceries = await create();
    const supermarket = await create({ name: 'Supermarket', parentId: groceries.id });
    await setCategoryHidden(deps, groceries.id, true);
    expect((await deps.categories.getCategory(supermarket.id))?.hidden).toBe(true);
    await expect(setCategoryHidden(deps, CATEGORIES.fees, true)).rejects.toMatchObject({
      code: 'built_in_locked',
    });
  });
});

describe('deleteCategory (R10, Flow 7 D)', () => {
  test('without a target the entries stay linked and Undo restores it', async () => {
    const { deps, spendOn } = await setup();
    await spendOn(CATEGORIES.food);
    const deletion = await deleteCategory(deps, CATEGORIES.food);
    expect(await deps.categories.getCategory(CATEGORIES.food)).toBeNull();
    expect(
      (await deps.transactions.getTransaction(`t-${CATEGORIES.food}`))?.postings[1]?.ref,
    ).toEqual({
      type: 'category',
      id: CATEGORIES.food,
    });
    await restoreCategoryDeletion(deps, deletion);
    expect(await deps.categories.getCategory(CATEGORIES.food)).not.toBeNull();
  });

  test('Move entries to… moves its and its subcategories’ entries, then deletes both', async () => {
    const { deps, create, spendOn } = await setup();
    const groceries = await create();
    const supermarket = await create({ name: 'Supermarket', parentId: groceries.id });
    await spendOn(groceries.id, 'a');
    await spendOn(supermarket.id, 'b');

    const deletion = await deleteCategory(deps, groceries.id, { moveTo: CATEGORIES.food });
    expect(deletion.categoryIds).toEqual([groceries.id, supermarket.id]);
    expect(await deps.transactions.countCategoryUses([CATEGORIES.food])).toBe(2);
    expect(await deps.categories.getCategory(supermarket.id)).toBeNull();

    await restoreCategoryDeletion(deps, deletion);
    expect(await deps.transactions.countCategoryUses([supermarket.id])).toBe(1);
    expect(await deps.transactions.countCategoryUses([CATEGORIES.food])).toBe(0);
  });

  test('refuses built-ins and a target of another type', async () => {
    const { deps } = await setup();
    await expect(deleteCategory(deps, CATEGORIES.fees)).rejects.toMatchObject({
      code: 'built_in_locked',
    });
    await expect(
      deleteCategory(deps, CATEGORIES.food, { moveTo: CATEGORIES.salary }),
    ).rejects.toMatchObject({
      code: 'invalid_category',
    });
  });

  test('a removed subcategory hands its entries to the parent (Flow 7 C)', async () => {
    const { deps, create, spendOn } = await setup();
    const groceries = await create();
    const supermarket = await create({ name: 'Supermarket', parentId: groceries.id });
    await spendOn(supermarket.id);
    await deleteCategory(deps, supermarket.id, { moveTo: groceries.id });
    expect(await deps.transactions.countCategoryUses([groceries.id])).toBe(1);
    expect(await deps.categories.getCategory(groceries.id)).not.toBeNull();
  });
});

describe('moveCategory (Flow 7 A reorder)', () => {
  test('moves among siblings and keeps the other types’ order', async () => {
    const { deps, create } = await setup();
    await create({ name: 'A' });
    await create({ name: 'B' });
    const c = await create({ name: 'C' });
    const expenseNames = async () =>
      (await deps.categories.listCategories({ type: 'expense' }))
        .filter((x) => !x.builtIn)
        .map((x) => x.name);
    expect(await expenseNames()).toEqual(['Food', 'A', 'B', 'C']);

    await moveCategory(deps, c.id, 0);
    expect(await expenseNames()).toEqual(['C', 'Food', 'A', 'B']);
    await moveCategory(deps, c.id, 2);
    expect(await expenseNames()).toEqual(['Food', 'A', 'C', 'B']);
    expect((await deps.categories.listCategories({ type: 'income' })).map((x) => x.name)).toEqual([
      'Salary',
    ]);
  });

  test('subcategories reorder within their parent only', async () => {
    const { deps, create } = await setup();
    const parent = await create({ name: 'Groceries' });
    await create({ name: 'Super', parentId: parent.id });
    const market = await create({ name: 'Market', parentId: parent.id });
    await moveCategory(deps, market.id, 0);
    const subs = (await deps.categories.listCategories({ type: 'expense' })).filter(
      (x) => x.parentId === parent.id,
    );
    expect(subs.map((x) => x.name)).toEqual(['Market', 'Super']);
  });
});
