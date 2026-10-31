import { buildTransaction } from '@/domain/ledger';
import { createInMemoryRepositories } from '@/testing/fakes/in-memory-repositories';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  aTransaction,
  mxn,
} from '@/testing/fixtures';

import { restoreEntries, setEntriesCategory } from './set-entries-category';

async function setup() {
  const repos = createInMemoryRepositories();
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of [...SCENARIO_CATEGORIES, aCategory({ id: 'old', name: 'Old' })]) {
    await repos.categories.saveCategory(category);
  }
  const spend = (id: string) =>
    repos.transactions.saveTransaction(
      aTransaction(
        buildTransaction('expense', {
          accountId: ACCOUNTS.bbva,
          categoryId: 'old',
          amount: mxn(100),
        }),
        { id },
      ),
    );
  return { repos, spend };
}

describe('setEntriesCategory (Flow 7 F)', () => {
  test('sets the category on several entries; Undo puts them back', async () => {
    const { repos, spend } = await setup();
    const a = await spend('a');
    await spend('b');
    const originals = await setEntriesCategory(repos, ['a', 'b'], CATEGORIES.food);
    expect(originals).toHaveLength(2);
    expect(await repos.transactions.countCategoryUses([CATEGORIES.food])).toBe(2);

    await restoreEntries(repos, originals);
    expect(await repos.transactions.getTransaction('a')).toEqual(a);
  });

  test('skips entries of the other type; refuses movement labels', async () => {
    const { repos, spend } = await setup();
    await spend('a');
    expect(await setEntriesCategory(repos, ['a'], CATEGORIES.salary)).toEqual([]);
    await repos.categories.saveCategory(
      aCategory({ id: 'lbl', name: 'Transfer', type: 'movement' }),
    );
    await expect(setEntriesCategory(repos, ['a'], 'lbl')).rejects.toMatchObject({
      code: 'invalid_category',
    });
  });
});
