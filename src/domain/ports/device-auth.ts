/** What unlocks this iPhone: the label of App lock follows it (Flow 9 D). */
export type DeviceAuthKind = 'face_id' | 'touch_id' | 'passcode' | 'none';

export type DeviceAuthResult = 'success' | 'cancelled' | 'failed' | 'lockout' | 'unavailable';

/** Face ID / Touch ID with the device passcode as fallback (App lock, Hide amounts, Export). */
export interface DeviceAuth {
  kind(): Promise<DeviceAuthKind>;
  authenticate(prompt: {
    message: string;
    fallback: string;
    cancel: string;
  }): Promise<DeviceAuthResult>;
}
