import type { PullPage, PushResult, SyncEntity, SyncRecord } from '../sync';
import type { Query } from './ledger-queries';

/** The server side of sync (Supabase RPC push/pull; an in-memory server in tests and demo). */
export interface SyncTransport {
  /** Idempotent upserts by id. Throws SyncError when the server can't be reached or refuses. */
  push(records: readonly SyncRecord[]): Promise<PushResult>;
  /** Changes since `cursor` (null = everything), oldest first. */
  pull(cursor: string | null, limit: number): Promise<PullPage>;
}

/** A batch of local changes and the outbox rows it covers. */
export type OutboxBatch = {
  readonly records: readonly SyncRecord[];
  /** Outbox row ids per aggregate, to mark synced (or keep, when rejected). */
  readonly changeIds: ReadonlyMap<string, readonly number[]>;
};

/** The local side: the outbox the repositories append to (Architecture · Sync 1). */
export interface SyncOutbox {
  /** The latest version of each changed aggregate, up to `limit` aggregates. */
  pending(limit: number): Promise<OutboxBatch>;
  markSynced(changeIds: readonly number[], at: number): Promise<void>;
  /** Aggregates waiting to sync, live (the chip's "3 waiting"). */
  pendingCount(): Query<number>;
  /** Flow 9 H · Discard change: drops a refused aggregate from this iPhone and the outbox. */
  discard(entity: SyncEntity, id: string): Promise<void>;
}

/** Applies pulled records: last write wins, never re-queued for push. */
export interface SyncInbox {
  apply(records: readonly SyncRecord[]): Promise<{ applied: number; skipped: number }>;
}

/** Sign-out wipes this iPhone (Architecture · Security). */
export interface LocalDataEraser {
  eraseAll(): Promise<void>;
}
