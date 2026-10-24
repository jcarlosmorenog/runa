import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { type RunaDatabase, createSqliteRepositories, runMigrations } from '@/infrastructure/db';
import * as schema from '@/infrastructure/db/schema';

import { FakeClock } from './fakes/fake-clock';
import { SequentialIds } from './fakes/sequential-ids';

/** A fresh in-memory SQLite (Node) with every migration applied, like the app's database. */
export function createTestDatabase(): RunaDatabase {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  runMigrations(db);
  return db;
}

/** The SQLite repositories on a fresh test database, for tests outside infrastructure/. */
export function createSqliteTestRepositories() {
  return createSqliteRepositories(createTestDatabase(), {
    clock: new FakeClock(),
    ids: new SequentialIds('posting'),
  });
}
