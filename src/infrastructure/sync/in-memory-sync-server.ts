import type { SyncTransport } from '@/domain/ports';
import {
  type PullPage,
  type PushResult,
  SyncError,
  type SyncErrorCode,
  type SyncRecord,
} from '@/domain/sync';

/** postings balance to 0 per currency (the server re-checks every transaction it accepts). */
function balances(record: SyncRecord): boolean {
  if (record.entity !== 'transaction' || !record.data) return true;
  const totals = new Map<string, number>();
  for (const leg of (record.data.postings as Record<string, unknown>[] | undefined) ?? []) {
    const currency = String(leg.currency);
    totals.set(currency, (totals.get(currency) ?? 0) + Number(leg.amount_minor));
  }
  return [...totals.values()].every((total) => total === 0);
}

/**
 * The sync server in memory, with the same rules as the Supabase RPCs: idempotent upserts by id,
 * last write wins per aggregate, transactions must balance, pull pages by a growing cursor.
 * Backs the transport contract tests, two-device tests and the app's demo backend.
 */
export class InMemorySyncServer implements SyncTransport {
  private readonly records = new Map<string, { record: SyncRecord; seq: number }>();
  private seq = 0;
  /** The next calls fail with this (Flow 9 H error states). */
  failure: SyncErrorCode | null = null;

  async push(batch: readonly SyncRecord[]): Promise<PushResult> {
    this.check();
    const rejected: PushResult['rejected'][number][] = [];
    for (const record of batch) {
      if (!balances(record)) {
        rejected.push({ entity: record.entity, id: record.id, code: 'unbalanced' });
        continue;
      }
      const key = `${record.entity}:${record.id}`;
      const current = this.records.get(key);
      if (current && current.record.updatedAt > record.updatedAt) continue;
      this.seq += 1;
      this.records.set(key, { record, seq: this.seq });
    }
    return { rejected };
  }

  async pull(cursor: string | null, limit: number): Promise<PullPage> {
    this.check();
    const after = cursor ? Number(cursor) : 0;
    const newer = [...this.records.values()]
      .filter((entry) => entry.seq > after)
      .sort((a, b) => a.seq - b.seq);
    const page = newer.slice(0, limit);
    const last = page[page.length - 1];
    return {
      records: page.map((entry) => entry.record),
      cursor: last ? String(last.seq) : cursor,
      hasMore: newer.length > page.length,
    };
  }

  /** What the server holds (tests). */
  get size(): number {
    return this.records.size;
  }

  private check(): void {
    if (this.failure) throw new SyncError(this.failure);
  }
}
