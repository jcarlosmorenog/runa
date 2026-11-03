import type { SettingsWriter } from '@/domain/ports';

/** Flow 8 E · MXN / Original: "The choice is remembered." */
export async function setInsightsCurrency(
  deps: { settings: SettingsWriter },
  mode: 'base' | 'original',
): Promise<void> {
  await deps.settings.saveSetting('insightsCurrency', mode);
}
