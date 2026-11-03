/** What syncs: whole aggregates (Architecture · Sync 4). Postings and account terms ride inside. */
export const SYNC_ENTITIES = ['category', 'account', 'schedule', 'transaction', 'fx_rate'] as const;
export type SyncEntity = (typeof SYNC_ENTITIES)[number];

/**
 * One aggregate as it travels: its rows keyed by column name, opaque to the domain. `deleted`
 * records are tombstones (R24); an fx rate's has no data.
 */
export type SyncRecord = {
  readonly entity: SyncEntity;
  readonly id: string;
  /** Last write wins on this (epoch ms). */
  readonly updatedAt: number;
  readonly deleted: boolean;
  readonly data: Readonly<Record<string, unknown>> | null;
};

/** Flow 9 H error states: each one says what happened and what to do. */
export type SyncErrorCode = 'offline' | 'unauthorized' | 'unavailable' | 'version';

export class SyncError extends Error {
  constructor(
    readonly code: SyncErrorCode,
    message: string = code,
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

/** A change the server refused (e.g. postings that don't balance): it stays on this iPhone. */
export type SyncRejection = {
  readonly entity: SyncEntity;
  readonly id: string;
  readonly code: string;
  readonly at: number;
};

export type PushResult = { readonly rejected: readonly Omit<SyncRejection, 'at'>[] };

export type PullPage = {
  readonly records: readonly SyncRecord[];
  /** Pass back to get the next page; null when the server has nothing yet. */
  readonly cursor: string | null;
  readonly hasMore: boolean;
};

/** Parents before children, so foreign keys hold while a pull is applied. */
export function inApplyOrder(records: readonly SyncRecord[]): SyncRecord[] {
  return [...records].sort(
    (a, b) => SYNC_ENTITIES.indexOf(a.entity) - SYNC_ENTITIES.indexOf(b.entity),
  );
}

/** Last write wins per aggregate (Architecture · Sync 5); a tie keeps what is here. */
export const remoteWins = (localUpdatedAt: number | null, remote: SyncRecord) =>
  localUpdatedAt === null || remote.updatedAt > localUpdatedAt;
