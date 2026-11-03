import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/di';
import { SyncError } from '@/domain/sync';
import { useSyncStatus } from '@/shared/sync-status';
import { useObservable } from '@/shared/use-observable';

/** After a write, wait this long so a burst of edits goes in one sync. */
const AFTER_WRITES_MS = 2_000;
/** Server down: retry after 30 s, doubling up to 5 min (Flow 9 H · auto-retries with backoff). */
const RETRY_MS = 30_000;
const RETRY_MAX_MS = 300_000;

/**
 * Architecture · Sync 7: syncs when someone signs in, when Runa comes to the foreground, when the
 * connection returns, after writes and on Sync now; keeps the shared status (chip, Sync & backup)
 * up to date. Renders nothing; nothing at all without a backend.
 */
export function SyncAgent() {
  const services = useServices();
  const auth = services.auth;
  const user = useObservable(auth?.user() ?? NO_USER);
  const online = useObservable(services.connectivity.online()) ?? true;
  const waiting = useObservable(services.sync.pendingCount()) ?? 0;
  const lastSyncedAt = useObservable(services.settings.setting('lastSyncedAt'));
  const rejected = useObservable(services.settings.setting('syncRejected'));
  const retry = useRef<{ timer?: ReturnType<typeof setTimeout>; delay: number }>({
    delay: RETRY_MS,
  });
  // Mounted once setup is done: with a backend the chip shows even signed out (session ended).
  const enabled = services.backend !== 'none';
  const signedIn = !!user;

  const run = useEffectEvent(async () => {
    const status = useSyncStatus.getState();
    if (!enabled || !signedIn || status.running || !online) return;
    clearTimeout(retry.current.timer);
    status.update({ running: true });
    try {
      await services.syncNow();
      retry.current.delay = RETRY_MS;
      const problem = useSyncStatus.getState().problem;
      useSyncStatus.getState().update({
        running: false,
        ...(problem && problem !== 'rejected' ? { problem: null, problemAt: null } : {}),
      });
    } catch (error) {
      const code = error instanceof SyncError ? error.code : 'unavailable';
      useSyncStatus.getState().update({
        running: false,
        ...(code === 'offline' ? {} : { problem: code, problemAt: Date.now() }),
      });
      if (code === 'unavailable') {
        retry.current.timer = setTimeout(
          () => useSyncStatus.getState().actions.syncNow?.(),
          retry.current.delay,
        );
        retry.current.delay = Math.min(retry.current.delay * 2, RETRY_MAX_MS);
      }
    }
  });

  useEffect(() => {
    useSyncStatus.getState().update({
      enabled,
      online,
      waiting,
      lastSyncedAt: lastSyncedAt ?? null,
    });
  }, [enabled, online, waiting, lastSyncedAt]);

  // Flow 9 L: the session ended (signed out by the server) → red until signed in again.
  useEffect(() => {
    if (!enabled || user === undefined) return;
    const status = useSyncStatus.getState();
    if (!signedIn) status.update({ problem: 'unauthorized', problemAt: Date.now() });
    else if (status.problem === 'unauthorized') status.update({ problem: null, problemAt: null });
  }, [enabled, signedIn, user]);

  // A refused change is a red problem until it's retried or discarded.
  useEffect(() => {
    const status = useSyncStatus.getState();
    if (rejected && rejected.length > 0) {
      status.update({ problem: 'rejected', problemAt: rejected[0]!.at });
    } else if (status.problem === 'rejected') {
      status.update({ problem: null, problemAt: null });
    }
  }, [rejected]);

  useEffect(() => {
    useSyncStatus.getState().update({
      actions: {
        syncNow: () => void run(),
        openStatus: () => router.push('/sync-status'),
      },
    });
  }, []);

  // Signed in (again), back online, or new writes (debounced).
  useEffect(() => {
    const timer = setTimeout(() => void run(), waiting > 0 ? AFTER_WRITES_MS : 0);
    return () => clearTimeout(timer);
  }, [enabled, user, online, waiting]);

  useEffect(() => {
    const backoff = retry.current;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
    });
    return () => {
      subscription.remove();
      clearTimeout(backoff.timer);
    };
  }, []);

  return null;
}

const NO_USER = {
  get: async () => null,
  observe: () => () => {},
};
