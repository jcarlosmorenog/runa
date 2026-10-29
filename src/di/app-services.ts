import { getRandomBytes } from 'expo-crypto';

import { createSqliteRepositories } from '@/infrastructure/db';
import { openDatabase } from '@/infrastructure/db/open-database';
import { DeviceCalendar, SystemClock } from '@/infrastructure/device/device-calendar';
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
  if (__DEV__) {
    void seedDevelopmentData({ ...repos, ids }, i18n.language as AppLanguage);
  }
  return bindServices(repos, { ids, calendar });
}
