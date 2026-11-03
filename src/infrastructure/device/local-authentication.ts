import {
  AuthenticationType,
  type LocalAuthenticationError,
  SecurityLevel,
  authenticateAsync,
  getEnrolledLevelAsync,
  isEnrolledAsync,
  supportedAuthenticationTypesAsync,
} from 'expo-local-authentication';

import type { DeviceAuth, DeviceAuthKind, DeviceAuthResult } from '@/domain/ports';

const CANCELLED: readonly LocalAuthenticationError[] = [
  'user_cancel',
  'system_cancel',
  'app_cancel',
];
const UNAVAILABLE: readonly LocalAuthenticationError[] = [
  'not_enrolled',
  'not_available',
  'passcode_not_set',
];

/** Face ID / Touch ID through expo-local-authentication, falling back to the device passcode. */
export class LocalAuthentication implements DeviceAuth {
  async kind(): Promise<DeviceAuthKind> {
    const [types, enrolled] = await Promise.all([
      supportedAuthenticationTypesAsync(),
      isEnrolledAsync(),
    ]);
    if (enrolled && types.includes(AuthenticationType.FACIAL_RECOGNITION)) return 'face_id';
    if (enrolled && types.includes(AuthenticationType.FINGERPRINT)) return 'touch_id';
    return (await getEnrolledLevelAsync()) === SecurityLevel.NONE ? 'none' : 'passcode';
  }

  async authenticate(prompt: {
    message: string;
    fallback: string;
    cancel: string;
  }): Promise<DeviceAuthResult> {
    const result = await authenticateAsync({
      promptMessage: prompt.message,
      fallbackLabel: prompt.fallback,
      cancelLabel: prompt.cancel,
    });
    if (result.success) return 'success';
    if (CANCELLED.includes(result.error)) return 'cancelled';
    if (UNAVAILABLE.includes(result.error)) return 'unavailable';
    return result.error === 'lockout' ? 'lockout' : 'failed';
  }
}
