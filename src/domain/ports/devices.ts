/** A signed-in install of Runa (Flow 9 J). Times are the server's (epoch ms). */
export type SignedInDevice = {
  /** This install's id (`Settings.installId`). */
  readonly id: string;
  /** The model, e.g. "iPhone 18 Pro". */
  readonly name: string;
  readonly signedInAt: number;
  readonly lastSyncedAt: number | null;
};

/**
 * The server's list of signed-in devices (Flow 9 J). Signing another device out marks it; that
 * device clears itself the next time it checks in, before it syncs.
 */
export interface DeviceDirectory {
  /** After a code is verified: this install is listed (again) as signed in. */
  register(device: { id: string; name: string }): Promise<void>;
  /** Before each sync: stamps it; `signedOut` = another device signed this one out. */
  checkIn(device: { id: string; name: string }): Promise<{ signedOut: boolean }>;
  /** Signed-in devices, most recently synced first. Throws a SyncError (e.g. offline). */
  list(): Promise<readonly SignedInDevice[]>;
  signOut(id: string): Promise<void>;
}
