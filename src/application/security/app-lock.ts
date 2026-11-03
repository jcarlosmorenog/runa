import type {
  DeviceAuth,
  DeviceAuthResult,
  SettingsReader,
  SettingsWriter,
  ThemePreference,
} from '@/domain/ports';
import { APP_LOCK_OFF, type RequireAfter } from '@/domain/security';

export type AppLockDeps = {
  settings: SettingsReader & SettingsWriter;
  deviceAuth: DeviceAuth;
};

/** The prompt's copy, in the app's language. */
export type AuthPrompt = Parameters<DeviceAuth['authenticate']>[0];

/** Flow 9 D: turning App lock on asks for Face ID once to confirm; nothing changes otherwise. */
export async function enableAppLock(
  deps: AppLockDeps,
  prompt: AuthPrompt,
): Promise<DeviceAuthResult> {
  const result = await deps.deviceAuth.authenticate(prompt);
  if (result !== 'success') return result;
  const current = (await deps.settings.getSetting('appLock')) ?? APP_LOCK_OFF;
  await deps.settings.saveSetting('appLock', { ...current, enabled: true });
  return result;
}

/** Off keeps the chosen Require after for next time. */
export async function disableAppLock(deps: AppLockDeps): Promise<void> {
  const current = (await deps.settings.getSetting('appLock')) ?? APP_LOCK_OFF;
  await deps.settings.saveSetting('appLock', { ...current, enabled: false });
}

export async function setRequireAfter(
  deps: AppLockDeps,
  requireAfter: RequireAfter,
): Promise<void> {
  const current = (await deps.settings.getSetting('appLock')) ?? APP_LOCK_OFF;
  await deps.settings.saveSetting('appLock', { ...current, requireAfter });
}

/** Flow 9 G · Theme: System · Light · Dark. */
export async function setTheme(
  deps: Pick<AppLockDeps, 'settings'>,
  theme: ThemePreference,
): Promise<void> {
  await deps.settings.saveSetting('theme', theme);
}

/** Flow 9 E · Hide amounts on: no prompt (it only hides). */
export async function hideAmounts(deps: AppLockDeps): Promise<void> {
  await deps.settings.saveSetting('hideAmounts', true);
}

/** Flow 9 E · Hide amounts off asks Face ID first. */
export async function showAmounts(
  deps: AppLockDeps,
  prompt: AuthPrompt,
): Promise<DeviceAuthResult> {
  const result = await deps.deviceAuth.authenticate(prompt);
  if (result === 'success') await deps.settings.saveSetting('hideAmounts', false);
  return result;
}
