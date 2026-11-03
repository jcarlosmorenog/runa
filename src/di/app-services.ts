import { getRandomBytes } from 'expo-crypto';

import { adoptExistingData, leaveSetup } from '@/application/setup';
import { createSqliteRepositories } from '@/infrastructure/db';
import { openDatabase } from '@/infrastructure/db/open-database';
import { DeviceCalendar, SystemClock } from '@/infrastructure/device/device-calendar';
import { LocalAuthentication } from '@/infrastructure/device/local-authentication';
import { LocalNotifications } from '@/infrastructure/device/local-notifications';
import { StaticConnectivity } from '@/infrastructure/device/static-connectivity';
import { ShareSheetExporter } from '@/infrastructure/device/share-file';
import { UuidV7Generator } from '@/infrastructure/device/uuid-v7';
import { type AppLanguage, i18n } from '@/shared/i18n';

import { seedDevelopmentData } from './dev-seed';
import { type Services, bindServices } from './services';

/** The composition root: the only place adapters are created. Call once, at app start. */
export function createAppServices(): Services {
  const clock = new SystemClock();
  const ids = new UuidV7Generator(clock, getRandomBytes);
  const calendar = new DeviceCalendar(clock);
  const repos = createSqliteRepositories(openDatabase(), { clock, ids });
  void adoptExistingData({ ...repos, calendar });
  const services = bindServices(repos, {
    ids,
    calendar,
    clock,
    deviceAuth: new LocalAuthentication(),
    files: new ShareSheetExporter(),
    notifier: new LocalNotifications(),
    connectivity: new StaticConnectivity(),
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
