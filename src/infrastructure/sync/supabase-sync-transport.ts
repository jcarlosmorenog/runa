import type { SupabaseClient } from '@supabase/supabase-js';

import type { SyncTransport } from '@/domain/ports';
import {
  type PullPage,
  type PushResult,
  SyncError,
  type SyncRecord,
  type SyncRejection,
} from '@/domain/sync';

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

type RpcError = { message: string; code?: string; status?: number } | null;

/** Supabase errors → Flow 9 H states. */
function toSyncError(error: NonNullable<RpcError>): SyncError {
  const text = `${error.code ?? ''} ${error.message}`.toLowerCase();
  if (text.includes('failed to fetch') || text.includes('network')) {
    return new SyncError('offline', error.message);
  }
  if (error.status === 401 || text.includes('jwt') || error.code === 'PGRST301') {
    return new SyncError('unauthorized', error.message);
  }
  if (text.includes('runa_protocol')) return new SyncError('version', error.message);
  return new SyncError('unavailable', error.message);
}

/**
 * SyncTransport over the `push_changes` / `pull_changes` RPCs (supabase/migrations). Tested live
 * against runa-dev (`pnpm test:supabase`); the in-memory server passes the same contract.
 */
export class SupabaseSyncTransport implements SyncTransport {
  constructor(private readonly client: SupabaseClient) {}

  async push(records: readonly SyncRecord[]): Promise<PushResult> {
    const { data, error, status } = await this.call('push_changes', {
      batch: records.map(toWire),
      protocol: SYNC_PROTOCOL,
    });
    if (error) throw toSyncError({ ...error, status });
    const result = data as { rejected: Omit<SyncRejection, 'at'>[] } | null;
    return { rejected: result?.rejected ?? [] };
  }

  async pull(cursor: string | null, limit: number): Promise<PullPage> {
    const { data, error, status } = await this.call('pull_changes', {
      since: cursor === null ? 0 : Number(cursor),
      max_records: limit,
      protocol: SYNC_PROTOCOL,
    });
    if (error) throw toSyncError({ ...error, status });
    const page = data as { records: WireRecord[]; cursor: number | null; has_more: boolean };
    return {
      records: page.records.map(fromWire),
      cursor: page.cursor === null ? cursor : String(page.cursor),
      hasMore: page.has_more,
    };
  }

  private async call(name: string, args: Record<string, unknown>) {
    try {
      return await this.client.rpc(name, args);
    } catch (error) {
      throw new SyncError('offline', error instanceof Error ? error.message : String(error));
    }
  }
}
