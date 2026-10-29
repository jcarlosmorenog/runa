import { type Services, bindServices } from '@/di';
import { createSqliteRepositories } from '@/infrastructure/db';

import { FakeCalendar } from './fakes/fake-calendar';
import { FakeClock } from './fakes/fake-clock';
import { SequentialIds } from './fakes/sequential-ids';
import { SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES } from './fixtures';
import { createTestDatabase } from './sqlite-test-database';

/** The app's services on a fresh SQLite test database, with the scenario accounts and categories. */
export async function createTestServices(calendar = new FakeCalendar()): Promise<Services> {
  const ids = new SequentialIds('id');
  const repos = createSqliteRepositories(createTestDatabase(), { clock: new FakeClock(), ids });
  for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
  for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
  return bindServices(repos, { ids, calendar });
}
