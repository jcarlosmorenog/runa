import { getRandomBytes } from 'expo-crypto';
import * as Device from 'expo-device';

import { adoptExistingData, leaveSetup } from '@/application/setup';
import { ensureInstallId } from '@/application/sync/session';
import { createSqliteRepositories } from '@/infrastructure/db';
import { openDatabase } from '@/infrastructure/db/open-database';
import { DeviceCalendar, SystemClock } from '@/infrastructure/device/device-calendar';
import { LocalAuthentication } from '@/infrastructure/device/local-authentication';
import { LocalNotifications } from '@/infrastructure/device/local-notifications';
import { NetInfoConnectivity } from '@/infrastructure/device/netinfo-connectivity';
import { ShareSheetExporter } from '@/infrastructure/device/share-file';
import { SystemClipboard } from '@/infrastructure/device/system-clipboard';
import { UuidV7Generator } from '@/infrastructure/device/uuid-v7';
import { DemoEmailAuth } from '@/infrastructure/sync/demo-email-auth';
import { InMemorySyncServer } from '@/infrastructure/sync/in-memory-sync-server';
import { createSupabaseClient } from '@/infrastructure/sync/supabase-client';
import { SupabaseDeviceDirectory } from '@/infrastructure/sync/supabase-device-directory';
import { SupabaseEmailAuth } from '@/infrastructure/sync/supabase-email-auth';
import { SupabaseSyncTransport } from '@/infrastructure/sync/supabase-sync-transport';
import { type AppLanguage, i18n } from '@/shared/i18n';

import { seedDevelopmentData } from './dev-seed';
import { type Backend, type Services, bindServices } from './services';

/**
 * Supabase when the build has its URL and publishable key (.env.local); in development,
 * EXPO_PUBLIC_RUNA_BACKEND=demo runs an in-memory server (code 123456) to try sign-in and sync,
 * and =none keeps Runa on this iPhone even with .env.local (Maestro: `pnpm start:e2e`; the .env
 * files always reach a development bundle, so only a variable they don't set can switch off).
 * Otherwise Runa stays on this iPhone (no sign-in, no sync).
 */
function createBackend(installId: Promise<string>): Backend {
  if (__DEV__ && process.env.EXPO_PUBLIC_RUNA_BACKEND === 'none') return null;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    const client = createSupabaseClient(url, key, installId);
    return {
      kind: 'supabase',
      transport: new SupabaseSyncTransport(client),
      auth: new SupabaseEmailAuth(client),
      devices: new SupabaseDeviceDirectory(client),
    };
  }
  if (__DEV__ && process.env.EXPO_PUBLIC_RUNA_BACKEND === 'demo') {
    const server = new InMemorySyncServer();
    return { kind: 'demo', transport: server, auth: new DemoEmailAuth(), devices: server };
  }
  return null;
}

/** The composition root: the only place adapters are created. Call once, at app start. */
export function createAppServices(): Services {
  const clock = new SystemClock();
  const ids = new UuidV7Generator(clock, getRandomBytes);
  const calendar = new DeviceCalendar(clock);
  const repos = createSqliteRepositories(openDatabase(), { clock, ids });
  void adoptExistingData({ ...repos, calendar });
  // One id per install: the Keychain session and Devices (Flow 9 J) both use it.
  const installId = ensureInstallId({ settings: repos.settings, ids });
  const services = bindServices(repos, {
    ids,
    calendar,
    clock,
    deviceAuth: new LocalAuthentication(),
    files: new ShareSheetExporter(),
    notifier: new LocalNotifications(),
    backend: createBackend(installId),
    connectivity: new NetInfoConnectivity(),
    clipboard: new SystemClipboard(),
    installId,
    deviceName: Device.modelName ?? 'iPhone',
  });
  // Open-ended series stay a year ahead (Flow 4 E).
  void services.extendSeries();
  if (!__DEV__) return services;
  return {
    ...services,
    loadSampleData: async () => {
      await seedDevelopmentData({ ...repos, ids }, i18n.language as AppLanguage);
      await leaveSetup({ ...repos, calendar });
    },
  };
}
