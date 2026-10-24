import Database from 'better-sqlite3';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type MigrationBundle, runMigrations } from './migrate';
import { MIGRATIONS } from './migrations.generated';
import * as schema from './schema';

const openEmpty = () => drizzle(new Database(':memory:'), { schema });

describe('runMigrations', () => {
  test('creates every v1 table', () => {
    const db = openEmpty();
    runMigrations(db);
    const tables = db
      .all<{ name: string }>(sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
      .map((t) => t.name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'accounts',
        'categories',
        'change_log',
        'fx_rates',
        'postings',
        'schedules',
        'transactions',
      ]),
    );
  });

  test('is idempotent and records each applied migration once', () => {
    const db = openEmpty();
    runMigrations(db);
    runMigrations(db);
    const applied = db.all<{ tag: string }>(sql`SELECT tag FROM __runa_migrations`);
    expect(applied.map((m) => m.tag)).toEqual(MIGRATIONS.journal.entries.map((e) => e.tag));
  });

  test('a failing migration is rolled back and not recorded', () => {
    const db = openEmpty();
    const broken: MigrationBundle = {
      journal: { entries: [{ idx: 0, tag: '0000_broken' }] },
      migrations: {
        m0000: 'CREATE TABLE ok (id TEXT);--> statement-breakpoint\nNOT VALID SQL;',
      },
    };
    expect(() => runMigrations(db, broken)).toThrow();
    expect(db.all(sql`SELECT name FROM sqlite_master WHERE name = 'ok'`)).toEqual([]);
    expect(db.all(sql`SELECT tag FROM __runa_migrations`)).toEqual([]);
  });

  test('the bundled migrations match drizzle/ (run `pnpm db:generate`)', () => {
    const script = join(__dirname, '../../../scripts/bundle-migrations.mjs');
    const expected = execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import('${script}').then(m => process.stdout.write(m.bundleMigrations()))`,
      ],
      { encoding: 'utf8' },
    );
    const actual = readFileSync(join(__dirname, 'migrations.generated.ts'), 'utf8');
    expect(actual).toBe(expected);
  });
});
