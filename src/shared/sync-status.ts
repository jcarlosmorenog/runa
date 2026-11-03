import { create } from 'zustand';

import type { SyncErrorCode } from '@/domain/sync';

/** A Flow 9 H error that needs the user (red): offline is a normal state, not one of these. */
export type SyncProblem = Exclude<SyncErrorCode, 'offline'> | 'rejected';

type SyncStatusState = {
  /** A backend is configured and someone is signed in: the chip shows. */
  readonly enabled: boolean;
  readonly online: boolean;
  readonly running: boolean;
  /** Aggregates waiting to sync. */
  readonly waiting: number;
  readonly problem: SyncProblem | null;
  /** When the problem happened (Copy details). */
  readonly problemAt: number | null;
  readonly lastSyncedAt: number | null;
  /** Registered by the sync agent at launch. */
  readonly actions: { syncNow?: () => void; openStatus?: () => void };
  update(partial: Partial<Omit<SyncStatusState, 'update'>>): void;
};

export const useSyncStatus = create<SyncStatusState>()((set) => ({
  enabled: false,
  online: true,
  running: false,
  waiting: 0,
  problem: null,
  problemAt: null,
  lastSyncedAt: null,
  actions: {},
  update: (partial) => set(partial),
}));

/** Flow 2 sync chip: Synced · Syncing · Offline · n waiting · Sync error. */
export type SyncChipState = 'synced' | 'syncing' | 'waiting' | 'offline' | 'error';

export function syncChipState(
  s: Pick<SyncStatusState, 'online' | 'running' | 'waiting' | 'problem'>,
): SyncChipState {
  if (s.problem) return 'error';
  if (!s.online) return 'offline';
  if (s.running) return 'syncing';
  return s.waiting > 0 ? 'waiting' : 'synced';
}
