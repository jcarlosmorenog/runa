import type { SupabaseClient } from '@supabase/supabase-js';

import type { SyncTransport } from '@/domain/ports';
import type { PullPage, PushResult, SyncRecord, SyncRejection } from '@/domain/sync';

import { callRpc } from './supabase-rpc';

/** Bumped when the wire format changes; the server refuses older apps (Flow 9 H · App too old). */
export const SYNC_PROTOCOL = 1;

type WireRecord = {
  entity: SyncRecord['entity'];
  id: string;
  updated_at: number;
  deleted: boolean;
  data: SyncRecord['data'];
};

const toWire = (record: SyncRecord): WireRecord => ({
  entity: record.entity,
  id: record.id,
  updated_at: record.updatedAt,
  deleted: record.deleted,
  data: record.data,
});

const fromWire = (record: WireRecord): SyncRecord => ({
  entity: record.entity,
  id: record.id,
  updatedAt: Number(record.updated_at),
  deleted: record.deleted,
  data: record.data,
});

/**
 * SyncTransport over the `push_changes` / `pull_changes` RPCs (supabase/migrations). Tested live
 * against runa-dev (`pnpm test:supabase`); the in-memory server passes the same contract.
 */
export class SupabaseSyncTransport implements SyncTransport {
  constructor(private readonly client: SupabaseClient) {}

  async push(records: readonly SyncRecord[]): Promise<PushResult> {
    const result = await callRpc<{ rejected: Omit<SyncRejection, 'at'>[] } | null>(
      this.client,
      'push_changes',
      { batch: records.map(toWire), protocol: SYNC_PROTOCOL },
    );
    return { rejected: result?.rejected ?? [] };
  }

  async pull(cursor: string | null, limit: number): Promise<PullPage> {
    const page = await callRpc<{ records: WireRecord[]; cursor: number | null; has_more: boolean }>(
      this.client,
      'pull_changes',
      { since: cursor === null ? 0 : Number(cursor), max_records: limit, protocol: SYNC_PROTOCOL },
    );
    return {
      records: page.records.map(fromWire),
      cursor: page.cursor === null ? cursor : String(page.cursor),
      hasMore: page.has_more,
    };
  }
}
