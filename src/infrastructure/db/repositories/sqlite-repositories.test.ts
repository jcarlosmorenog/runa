import { asc, eq, sql } from 'drizzle-orm';

import { buildTransaction } from '@/domain/ledger';
import { describeRepositoryContracts } from '@/testing/contracts/repository-contracts';
import { FakeClock } from '@/testing/fakes/fake-clock';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  aTransaction,
  anAccount,
  mxn,
} from '@/testing/fixtures';
import { createTestDatabase } from '@/testing/sqlite-test-database';

import { createSqliteRepositories } from '..';
import { categories, changeLog, postings } from '../schema';
import { errorMessages } from '../sqlite-errors';

describeRepositoryContracts('SQLite', () =>
  createSqliteRepositories(createTestDatabase(), {
    clock: new FakeClock(),
    ids: new SequentialIds('posting'),
  }),
);

describe('SQLite adapters · storage details', () => {
  const setup = () => {
    const db = createTestDatabase();
    const clock = new FakeClock();
    const repos = createSqliteRepositories(db, { clock, ids: new SequentialIds('posting') });
    return { db, clock, repos };
  };

  test('every write appends to the change log', async () => {
    const { db, repos } = setup();
    await repos.accounts.saveAccount(anAccount());
    await repos.categories.saveCategory(aCategory());
    await repos.categories.saveCategory(aCategory({ name: 'Comida' }));

    const log = db.select().from(changeLog).orderBy(asc(changeLog.id)).all();
    expect(log.map(({ entity, entityId, op }) => [entity, entityId, op])).toEqual([
      ['account', ACCOUNTS.bbva, 'upsert'],
      ['category', CATEGORIES.food, 'upsert'],
      ['category', CATEGORIES.food, 'upsert'],
    ]);
    expect(log.every((entry) => entry.syncedAt === null)).toBe(true);
  });

  test('a failed write leaves no change-log entry', async () => {
    const { db, repos } = setup();
    await repos.categories.saveCategory(aCategory());
    await expect(
      repos.categories.saveCategory(aCategory({ id: 'dup', name: 'FOOD' })),
    ).rejects.toMatchObject({ code: 'duplicate_name' });
    expect(db.select().from(changeLog).all()).toHaveLength(1);
  });

  test('keeps created_at and moves updated_at on update', async () => {
    const { db, clock, repos } = setup();
    await repos.categories.saveCategory(aCategory());
    const created = clock.now();
    clock.advance(60_000);
    await repos.categories.saveCategory(aCategory({ hidden: true }));

    const row = db.select().from(categories).where(eq(categories.id, CATEGORIES.food)).get();
    expect(row).toMatchObject({ createdAt: created, updatedAt: created + 60_000, deletedAt: null });
  });

  test('a deleted category frees its name', async () => {
    const { db, repos } = setup();
    await repos.categories.saveCategory(aCategory());
    db.update(categories).set({ deletedAt: 1 }).where(eq(categories.id, CATEGORIES.food)).run();

    await repos.categories.saveCategory(aCategory({ id: 'new-food' }));
    expect((await repos.categories.findCategoryByName('food'))?.id).toBe('new-food');
  });

  test('postings get their own ids and line numbers', async () => {
    const { db, repos } = setup();
    for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
    for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
    const draft = buildTransaction('expense', {
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
    });
    await repos.transactions.saveTransaction(aTransaction(draft));

    const rows = db.select().from(postings).orderBy(asc(postings.line)).all();
    expect(rows.map((r) => [r.id, r.line, r.accountId, r.categoryId, r.amountMinor])).toEqual([
      ['posting-0001', 0, ACCOUNTS.bbva, null, -25000],
      ['posting-0002', 1, null, CATEGORIES.food, 25000],
    ]);
  });

  test('the schema rejects a posting with no target or two targets', () => {
    const { db } = setup();
    db.run(sql`PRAGMA foreign_keys = OFF`); // isolate the CHECK constraint
    const insertPosting = (accountId: string | null, categoryId: string | null) => () =>
      db.run(sql`INSERT INTO postings (id, transaction_id, line, account_id, category_id, amount_minor, currency)
        VALUES ('p', 't', 0, ${accountId}, ${categoryId}, 100, 'MXN')`);
    expect(rootMessage(thrownBy(insertPosting(null, null)))).toMatch(/CHECK constraint failed/);
    expect(rootMessage(thrownBy(insertPosting('a', 'c')))).toMatch(/CHECK constraint failed/);
  });

  test('foreign keys are enforced', async () => {
    const { repos } = setup();
    const draft = buildTransaction('expense', {
      accountId: 'missing-account',
      categoryId: CATEGORIES.food,
      amount: mxn(250),
    });
    const error = await repos.transactions.saveTransaction(aTransaction(draft)).catch((e) => e);
    expect(rootMessage(error)).toMatch(/FOREIGN KEY constraint failed/);
  });
});

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

/** Drizzle wraps driver errors; the SQLite reason is at the end of the `cause` chain. */
function rootMessage(error: unknown): string {
  return errorMessages(error).at(-1) ?? '';
}
