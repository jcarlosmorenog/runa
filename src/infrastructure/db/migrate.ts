import { sql } from 'drizzle-orm';

import type { RunaDatabase } from './database';
import { MIGRATIONS } from './migrations.generated';

/** drizzle-kit output (journal + SQL), embedded by scripts/bundle-migrations.mjs. */
export type MigrationBundle = {
  readonly journal: {
    readonly entries: readonly { readonly idx: number; readonly tag: string }[];
  };
  readonly migrations: Readonly<Record<string, string>>;
};

const BREAKPOINT = '--> statement-breakpoint';

/**
 * Applies pending migrations in order, each in its own DB transaction.
 * Same code path on expo-sqlite (app) and better-sqlite3 (tests).
 */
export function runMigrations(db: RunaDatabase, bundle: MigrationBundle = MIGRATIONS): void {
  db.run(
    sql`CREATE TABLE IF NOT EXISTS __runa_migrations (tag TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)`,
  );
  const applied = new Set(
    db.all<{ tag: string }>(sql`SELECT tag FROM __runa_migrations`).map((row) => row.tag),
  );

  for (const { idx, tag } of bundle.journal.entries) {
    if (applied.has(tag)) continue;
    const source = bundle.migrations[`m${String(idx).padStart(4, '0')}`];
    if (source === undefined) throw new Error(`Missing migration ${tag}`);

    db.transaction((tx) => {
      for (const statement of source.split(BREAKPOINT)) {
        if (statement.trim()) tx.run(sql.raw(statement));
      }
      tx.run(sql`INSERT INTO __runa_migrations (tag, applied_at) VALUES (${tag}, ${Date.now()})`);
    });
  }
}
