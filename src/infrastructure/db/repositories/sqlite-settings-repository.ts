import { eq } from 'drizzle-orm';

import type {
  Clock,
  Query,
  SettingKey,
  Settings,
  SettingsReader,
  SettingsWriter,
} from '@/domain/ports';

import type { ChangeFeed } from '../change-feed';
import type { RunaDatabase } from '../database';
import { appSettings } from '../schema';

/** Device settings as JSON rows. Local only: not in the change log until Flow 9 sync. */
export class SqliteSettingsRepository implements SettingsReader, SettingsWriter {
  private readonly queries = new Map<SettingKey, Query<unknown>>();

  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async getSetting<K extends SettingKey>(key: K): Promise<Settings[K] | null> {
    return this.read(key);
  }

  setting<K extends SettingKey>(key: K): Query<Settings[K] | null> {
    const cached = this.queries.get(key) as Query<Settings[K] | null> | undefined;
    if (cached) return cached;
    const query: Query<Settings[K] | null> = {
      get: async () => this.read(key),
      observe: (listener) => this.changes.subscribe(() => listener(this.read(key))),
    };
    this.queries.set(key, query);
    return query;
  }

  async saveSetting<K extends SettingKey>(key: K, value: Settings[K] | null): Promise<void> {
    if (value === null) {
      this.db.delete(appSettings).where(eq(appSettings.key, key)).run();
    } else {
      const row = { value: JSON.stringify(value), updatedAt: this.clock.now() };
      this.db
        .insert(appSettings)
        .values({ key, ...row })
        .onConflictDoUpdate({ target: appSettings.key, set: row })
        .run();
    }
    this.changes.notify();
  }

  private read<K extends SettingKey>(key: K): Settings[K] | null {
    const row = this.db.select().from(appSettings).where(eq(appSettings.key, key)).get();
    return row ? (JSON.parse(row.value) as Settings[K]) : null;
  }
}
