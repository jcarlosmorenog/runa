import type { Clock, IdGenerator } from '@/domain/ports';

import { ChangeFeed } from './change-feed';
import type { RunaDatabase } from './database';
import { SqliteAccountRepository } from './repositories/sqlite-account-repository';
import { SqliteCategoryRepository } from './repositories/sqlite-category-repository';
import { SqliteFxRateRepository } from './repositories/sqlite-fx-rate-repository';
import { SqliteScheduleRepository } from './repositories/sqlite-schedule-repository';
import { SqliteSettingsRepository } from './repositories/sqlite-settings-repository';
import { SqliteTransactionRepository } from './repositories/sqlite-transaction-repository';
import { SqliteAiStore } from './sqlite-ai-store';
import { SqliteLedgerQueries } from './sqlite-ledger-queries';
import { SqliteSyncStore } from './sqlite-sync-store';

export { ChangeFeed } from './change-feed';
export type { RunaDatabase } from './database';
export { runMigrations } from './migrate';

/** Repositories and live ledger queries over one database, sharing one change feed. */
export function createSqliteRepositories(
  db: RunaDatabase,
  {
    clock,
    ids,
    changes = new ChangeFeed(),
  }: { clock: Clock; ids: IdGenerator; changes?: ChangeFeed },
) {
  return {
    accounts: new SqliteAccountRepository(db, clock, changes),
    categories: new SqliteCategoryRepository(db, clock, changes),
    rates: new SqliteFxRateRepository(db, clock, changes),
    schedules: new SqliteScheduleRepository(db, clock, changes),
    settings: new SqliteSettingsRepository(db, clock, changes),
    transactions: new SqliteTransactionRepository(db, clock, ids, changes),
    ledger: new SqliteLedgerQueries(db, changes),
    sync: new SqliteSyncStore(db, clock, changes),
    ai: new SqliteAiStore(db, clock),
  };
}
