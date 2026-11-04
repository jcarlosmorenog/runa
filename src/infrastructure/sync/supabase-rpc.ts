import type { SupabaseClient } from '@supabase/supabase-js';

import { SyncError } from '@/domain/sync';

type RpcError = { message: string; code?: string; status?: number };

/** Supabase errors → Flow 9 H states. */
function toSyncError(error: RpcError): SyncError {
  const text = `${error.code ?? ''} ${error.message}`.toLowerCase();
  // "Network request failed" (iOS), "Failed to fetch" (browsers), "fetch failed" (Node).
  if (/failed to fetch|fetch failed|network/.test(text)) {
    return new SyncError('offline', error.message);
  }
  if (error.status === 401 || text.includes('jwt') || error.code === 'PGRST301') {
    return new SyncError('unauthorized', error.message);
  }
  if (text.includes('runa_protocol')) return new SyncError('version', error.message);
  return new SyncError('unavailable', error.message);
}

/** Calls a Runa RPC (supabase/migrations); failures throw a SyncError. */
export async function callRpc<T>(
  client: SupabaseClient,
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  let response;
  try {
    response = await client.rpc(name, args);
  } catch (error) {
    throw new SyncError('offline', error instanceof Error ? error.message : String(error));
  }
  if (response.error) throw toSyncError({ ...response.error, status: response.status });
  return response.data as T;
}
