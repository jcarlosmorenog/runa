import type { DeviceDirectory, SignedInDevice, SyncTransport } from '@/domain/ports';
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

type DeviceRow = SignedInDevice & { signedOutAt: number | null };

/**
 * The sync server in memory, with the same rules as the Supabase RPCs: idempotent upserts by id,
 * last write wins per aggregate, transactions must balance, pull pages by a growing cursor; and
 * the signed-in devices (Flow 9 J). Backs the contract tests, two-device tests and the demo backend.
 */
export class InMemorySyncServer implements SyncTransport, DeviceDirectory {
  private readonly records = new Map<string, { record: SyncRecord; seq: number }>();
  private readonly devices = new Map<string, DeviceRow>();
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

  async register(device: { id: string; name: string }): Promise<void> {
    this.check();
    const now = Date.now();
    const row = this.devices.get(device.id);
    this.devices.set(device.id, {
      id: device.id,
      name: device.name,
      signedInAt: now,
      lastSyncedAt: row?.lastSyncedAt ?? null,
      signedOutAt: null,
    });
  }

  async checkIn(device: { id: string; name: string }): Promise<{ signedOut: boolean }> {
    this.check();
    const row = this.devices.get(device.id);
    if (row?.signedOutAt != null) return { signedOut: true };
    const now = Date.now();
    this.devices.set(device.id, {
      id: device.id,
      name: device.name,
      signedInAt: row?.signedInAt ?? now,
      lastSyncedAt: now,
      signedOutAt: null,
    });
    return { signedOut: false };
  }

  async list(): Promise<readonly SignedInDevice[]> {
    this.check();
    return [...this.devices.values()]
      .filter((row) => row.signedOutAt === null)
      .sort(
        (a, b) => (b.lastSyncedAt ?? -1) - (a.lastSyncedAt ?? -1) || b.signedInAt - a.signedInAt,
      )
      .map(({ signedOutAt: _, ...device }) => device);
  }

  async signOut(id: string): Promise<void> {
    this.check();
    const row = this.devices.get(id);
    if (row) this.devices.set(id, { ...row, signedOutAt: Date.now() });
  }

  /** What the server holds (tests). */
  get size(): number {
    return this.records.size;
  }

  private check(): void {
    if (this.failure) throw new SyncError(this.failure);
  }
}
