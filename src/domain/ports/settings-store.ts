import type { CurrencyCode } from '../money';
import type { ReminderSettings } from '../reminders';
import type { AppLock } from '../security';
import type { SetupProgress } from '../setup';
import type { SyncRejection } from '../sync';
import type { Query } from './ledger-queries';

/** Settings kept on this device (synced with Flow 9). */
export type Settings = {
  baseCurrency: CurrencyCode;
  /** Flow 1 setup in progress, so it reopens at the same step. */
  setupProgress: SetupProgress;
  /** When setup ended (epoch ms); from then on the app opens on the Ledger. */
  setupCompletedAt: number;
  /** Flow 9 D: Face ID lock and Require after; this device only. */
  appLock: AppLock;
  /** Flow 9 E: amounts show ••••• until Face ID; this device only. */
  hideAmounts: boolean;
  /** Flow 9 F: due-day and card reminders; this device only. */
  reminders: ReminderSettings;
  /** Flow 9 G: System · Light · Dark, applied at once; this device only. */
  theme: ThemePreference;
  /** Flow 9 H: where the last pull stopped; this device only. */
  syncCursor: string;
  /** Flow 9 H: when sync last finished without an error (epoch ms). */
  lastSyncedAt: number;
  /** Flow 9 H: changes the server refused; they stay here until retried or discarded. */
  syncRejected: readonly SyncRejection[];
  /** Flow 9 L: the email signed in on this iPhone, for signing in again (locked). */
  signedInEmail: string;
  /** Flow 1 · 3: a code was verified and Restoring hasn't finished yet. */
  restorePending: boolean;
  /** Flow 9 B · Profile name (this device for now). */
  profileName: string;
  /** AI harness guardrail: category suggestions on (default) or off. */
  aiSuggestions: boolean;
  /** Flow 8 E: Insights in the base currency (default) or Original; remembered. */
  insightsCurrency: 'base' | 'original';
  /**
   * This install of Runa. The Keychain outlives deleting the app, so the session is stored under
   * this id: a reinstall gets a new one and signs in again (Flow 1 · Restoring). Kept on sign out.
   */
  installId: string;
};

export type ThemePreference = 'system' | 'light' | 'dark';
export type SettingKey = keyof Settings;

export interface SettingsReader {
  getSetting<K extends SettingKey>(key: K): Promise<Settings[K] | null>;
  /** The same value, live (the root layout's setup guard). Same Query for the same key. */
  setting<K extends SettingKey>(key: K): Query<Settings[K] | null>;
}

export interface SettingsWriter {
  /** null removes the setting. */
  saveSetting<K extends SettingKey>(key: K, value: Settings[K] | null): Promise<void>;
}
