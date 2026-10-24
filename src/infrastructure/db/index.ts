import type { Clock, IdGenerator } from '@/domain/ports';

import type { RunaDatabase } from './database';
import { SqliteAccountRepository } from './repositories/sqlite-account-repository';
import { SqliteCategoryRepository } from './repositories/sqlite-category-repository';
import { SqliteTransactionRepository } from './repositories/sqlite-transaction-repository';

export type { RunaDatabase } from './database';
export { runMigrations } from './migrate';

export function createSqliteRepositories(
  db: RunaDatabase,
  { clock, ids }: { clock: Clock; ids: IdGenerator },
) {
  return {
    accounts: new SqliteAccountRepository(db, clock),
    categories: new SqliteCategoryRepository(db, clock),
    transactions: new SqliteTransactionRepository(db, clock, ids),
  };
}
