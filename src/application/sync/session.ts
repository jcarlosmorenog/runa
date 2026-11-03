import { leaveSetup } from '@/application/setup';
import type {
  AccountReader,
  EmailAuth,
  IdGenerator,
  LocalCalendar,
  SettingsReader,
  SettingsWriter,
  VerifyCodeResult,
} from '@/domain/ports';

import { type SyncDeps, type SyncProgress, syncNow } from './sync-now';

type SessionDeps = { auth: EmailAuth; settings: SettingsReader & SettingsWriter };

/**
 * Flow 1 · 2 (and Flow 9 L): checks the code. On a first sign-in (nothing set up here yet) the
 * Restoring step is marked pending before the session appears, so the app waits for it.
 */
export async function verifySignIn(
  deps: SessionDeps,
  email: string,
  code: string,
): Promise<VerifyCodeResult> {
  const firstSignIn = (await deps.settings.getSetting('setupCompletedAt')) === null;
  if (firstSignIn) await deps.settings.saveSetting('restorePending', true);
  const result = await deps.auth.verifyCode(email.trim().toLowerCase(), code);
  if (result === 'ok') {
    await deps.settings.saveSetting('signedInEmail', email.trim().toLowerCase());
  } else if (firstSignIn) {
    await deps.settings.saveSetting('restorePending', null);
  }
  return result;
}

/**
 * Flow 1 · 3 Restoring: pulls everything. A returning user (accounts came down) goes straight to
 * the Ledger; a new one continues to setup. Throws a SyncError so the screen can offer Try again.
 */
export async function restoreData(
  deps: SyncDeps & { accounts: AccountReader; calendar: LocalCalendar },
  onProgress?: (progress: SyncProgress) => void,
): Promise<{ restored: boolean }> {
  await syncNow(deps, onProgress);
  const restored = (await deps.accounts.listAccounts({ includeArchived: true })).length > 0;
  if (restored) await leaveSetup(deps);
  await deps.settings.saveSetting('restorePending', null);
  return { restored };
}

/** This install's id, made on the first launch (see `Settings.installId`). */
export async function ensureInstallId(deps: {
  settings: SettingsReader & SettingsWriter;
  ids: IdGenerator;
}): Promise<string> {
  const existing = await deps.settings.getSetting('installId');
  if (existing) return existing;
  const id = deps.ids.next();
  await deps.settings.saveSetting('installId', id);
  return id;
}

/** Flow 9 B · Profile name; null clears it. */
export async function saveProfileName(
  deps: Pick<SessionDeps, 'settings'>,
  name: string | null,
): Promise<void> {
  await deps.settings.saveSetting('profileName', name);
}
