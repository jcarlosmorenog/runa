import type {
  Clock,
  SettingsReader,
  SettingsWriter,
  SyncInbox,
  SyncOutbox,
  SyncTransport,
} from '@/domain/ports';
import type { SyncEntity, SyncRejection } from '@/domain/sync';

export type SyncDeps = {
  outbox: SyncOutbox;
  inbox: SyncInbox;
  transport: SyncTransport;
  settings: SettingsReader & SettingsWriter;
  clock: Clock;
};

export type SyncSummary = { pushed: number; pulled: number; rejected: number };

/** Restoring (Flow 1 · 3): aggregates received so far, by kind. */
export type SyncProgress = Readonly<Partial<Record<SyncEntity, number>>>;

const PUSH_BATCH = 100;
const PULL_PAGE = 500;
/** A single user's outbox is small; read it whole and push it in batches. */
const OUTBOX_ALL = 100_000;

/**
 * Architecture · Sync: push every waiting aggregate (refused ones stay waiting and are listed in
 * Flow 9 H), then pull everything since the last cursor and apply it last-write-wins. Throws a
 * SyncError (offline, session expired, server down, app too old); nothing is lost on failure.
 */
export async function syncNow(
  deps: SyncDeps,
  onProgress?: (progress: SyncProgress) => void,
): Promise<SyncSummary> {
  const now = deps.clock.now();
  const batch = await deps.outbox.pending(OUTBOX_ALL);
  const rejections: SyncRejection[] = [];
  let pushed = 0;
  for (let i = 0; i < batch.records.length; i += PUSH_BATCH) {
    const records = batch.records.slice(i, i + PUSH_BATCH);
    const result = await deps.transport.push(records);
    const refused = new Set(result.rejected.map((r) => `${r.entity}:${r.id}`));
    rejections.push(...result.rejected.map((r) => ({ ...r, at: now })));
    const synced = records
      .filter((r) => !refused.has(`${r.entity}:${r.id}`))
      .flatMap((r) => batch.changeIds.get(`${r.entity}:${r.id}`) ?? []);
    if (synced.length > 0) await deps.outbox.markSynced(synced, now);
    pushed += records.length - refused.size;
  }
  await deps.settings.saveSetting('syncRejected', rejections.length > 0 ? rejections : null);

  let cursor = await deps.settings.getSetting('syncCursor');
  let pulled = 0;
  const progress: Partial<Record<SyncEntity, number>> = {};
  for (;;) {
    const page = await deps.transport.pull(cursor, PULL_PAGE);
    if (page.records.length > 0) {
      await deps.inbox.apply(page.records);
      pulled += page.records.length;
      for (const record of page.records) {
        progress[record.entity] = (progress[record.entity] ?? 0) + 1;
      }
      onProgress?.({ ...progress });
    }
    if (page.cursor !== cursor && page.cursor !== null) {
      cursor = page.cursor;
      await deps.settings.saveSetting('syncCursor', cursor);
    }
    if (!page.hasMore) break;
  }
  await deps.settings.saveSetting('lastSyncedAt', deps.clock.now());
  return { pushed, pulled, rejected: rejections.length };
}

/** Flow 9 H · Discard change: "This removes it from this iPhone too." */
export async function discardRejected(
  deps: Pick<SyncDeps, 'outbox' | 'settings'>,
  rejection: Pick<SyncRejection, 'entity' | 'id'>,
): Promise<void> {
  await deps.outbox.discard(rejection.entity, rejection.id);
  const left = ((await deps.settings.getSetting('syncRejected')) ?? []).filter(
    (r) => r.entity !== rejection.entity || r.id !== rejection.id,
  );
  await deps.settings.saveSetting('syncRejected', left.length > 0 ? left : null);
}
