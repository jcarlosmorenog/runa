import { and, desc, eq } from 'drizzle-orm';

import type { DatedRate } from '@/domain/finance';
import { currency } from '@/domain/money';
import type { Clock, FxRateReader, FxRateWriter, RateKey } from '@/domain/ports';
import { localDate } from '@/domain/time';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { fxRates } from '../schema';

type RateRow = typeof fxRates.$inferSelect;

export function toDatedRate(row: RateRow): DatedRate {
  return {
    date: localDate(row.date),
    base: currency(row.base),
    quote: currency(row.quote),
    rate: row.rate,
    source: row.source,
  };
}

const keyOf = (key: RateKey) => `${key.date}:${key.base}:${key.quote}:${key.source}`;

/** Exchange rates (Data model · FX_RATE): Banxico's cache and the owner's manual ones. */
export class SqliteFxRateRepository implements FxRateReader, FxRateWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async listRates(): Promise<DatedRate[]> {
    return this.db
      .select()
      .from(fxRates)
      .orderBy(desc(fxRates.date), desc(fxRates.source))
      .all()
      .map(toDatedRate);
  }

  async saveRate(rate: DatedRate): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      tx.insert(fxRates)
        .values({ ...rate, updatedAt: now })
        .onConflictDoUpdate({
          target: [fxRates.date, fxRates.base, fxRates.quote, fxRates.source],
          set: { rate: rate.rate, updatedAt: now },
        })
        .run();
      recordChange(tx, 'fx_rate', keyOf(rate), 'upsert', now);
    });
    this.changes.notify();
  }

  async deleteRate(key: RateKey): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      tx.delete(fxRates)
        .where(
          and(
            eq(fxRates.date, key.date),
            eq(fxRates.base, key.base),
            eq(fxRates.quote, key.quote),
            eq(fxRates.source, key.source),
          ),
        )
        .run();
      recordChange(tx, 'fx_rate', keyOf(key), 'delete', now);
    });
    this.changes.notify();
  }
}
