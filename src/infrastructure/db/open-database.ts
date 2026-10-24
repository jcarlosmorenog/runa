import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import type { RunaDatabase } from './database';
import { runMigrations } from './migrate';
import * as schema from './schema';

/** Opens (or creates) the app database and brings it to the latest schema. */
export function openDatabase(name = 'runa.db'): RunaDatabase {
  const sqlite = openDatabaseSync(name, { enableChangeListener: true });
  sqlite.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const db = drizzle(sqlite, { schema });
  runMigrations(db);
  return db;
}
