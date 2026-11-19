/** Flow 9 D · Require after: Immediately · 1 min · 5 min · 15 min, in seconds. */
export const REQUIRE_AFTER_SECONDS = [0, 60, 300, 900] as const;
export type RequireAfter = (typeof REQUIRE_AFTER_SECONDS)[number];

/** Flow 9 D · App lock, kept on this device (never synced). */
export type AppLock = {
  readonly enabled: boolean;
  readonly requireAfter: RequireAfter;
};

/** Require after starts at 1 min: Immediately asked on every app switch (owner, 2026-11-18). */
export const APP_LOCK_OFF: AppLock = { enabled: false, requireAfter: 60 };

/**
 * Back from the background: lock again once it was away at least `requireAfter` (Immediately =
 * any time it left).
 */
export function locksOnReturn(lock: AppLock, awayMs: number): boolean {
  return lock.enabled && awayMs >= lock.requireAfter * 1000;
}
