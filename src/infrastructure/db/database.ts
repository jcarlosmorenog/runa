import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema';

/**
 * Any synchronous Drizzle SQLite database with our schema: expo-sqlite in the app,
 * better-sqlite3 in Jest. Repositories depend on this, never on a driver.
 * The run-result type differs per driver, hence `any`.
 */
export type RunaDatabase = BaseSQLiteDatabase<'sync', any, typeof schema>;
