import * as ExpoClipboard from 'expo-clipboard';

import type { Clipboard } from '@/domain/ports';

/** Writes plain text to the iOS clipboard (Flow 9 H · Copy details, ADR-0005). */
export class SystemClipboard implements Clipboard {
  async copy(text: string): Promise<void> {
    await ExpoClipboard.setStringAsync(text);
  }
}
