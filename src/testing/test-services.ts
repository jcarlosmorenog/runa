import { type Backend, type Services, bindServices } from '@/di';
import { createSqliteRepositories } from '@/infrastructure/db';
import { StaticConnectivity } from '@/infrastructure/device/static-connectivity';
import { fxRates } from '@/infrastructure/db/schema';

import { FakeCalendar } from './fakes/fake-calendar';
import { FakeClipboard } from './fakes/fake-clipboard';
import { FakeClock } from './fakes/fake-clock';
import { FakeDeviceAuth } from './fakes/fake-device-auth';
import { FakeFileExporter } from './fakes/fake-file-exporter';
import { FakeNotifier } from './fakes/fake-notifier';
import { SequentialIds } from './fakes/sequential-ids';
import {
  INTEREST_EARNED,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  anAccount,
} from './fixtures';
import { createTestDatabase } from './sqlite-test-database';

export const TEST_CARD = 'acc-bbva-oro';

/** The R11 movement labels, as seeded. */
export const MOVEMENT_LABELS = [
  aCategory({
    id: 'lbl-transfer',
    name: 'Transfer',
    type: 'movement',
    icon: 'arrow-left-right',
    color: 'gray',
    seedKey: 'transfer',
    sortOrder: 20,
  }),
  aCategory({
    id: 'lbl-card',
    name: 'Card payment',
    type: 'movement',
    icon: 'credit-card',
    color: 'purple',
    seedKey: 'card_payment',
    sortOrder: 21,
  }),
  aCategory({
    id: 'lbl-fx',
    name: 'Currency exchange',
    type: 'movement',
    icon: 'circle-dollar-sign',
    color: 'teal',
    seedKey: 'currency_exchange',
    sortOrder: 22,
  }),
];

type Options = {
  calendar?: FakeCalendar;
  /** Cached Banxico rates, e.g. `{ date: '2026-10-14', base: 'USD', quote: 'MXN', rate: '18.55' }`. */
  rates?: { date: string; base: string; quote: string; rate: string }[];
  /** A fresh install: no accounts, categories or settings (Flow 1 setup). */
  fresh?: boolean;
  /** Face ID: succeeds unless the test says otherwise. */
  deviceAuth?: FakeDeviceAuth;
  /** The share sheet: keeps what was exported. */
  files?: FakeFileExporter;
  /** Local reminders: permission granted unless the test says otherwise. */
  notifier?: FakeNotifier;
  /** A server to sync with (an InMemorySyncServer + DemoEmailAuth); none by default. */
  backend?: Backend;
  connectivity?: StaticConnectivity;
  clipboard?: FakeClipboard;
  /** This install's id (Flow 9 J): give each phone of a multi-phone test its own. */
  installId?: string;
};

/**
 * The app's services on a fresh SQLite test database: scenario accounts + a card, categories
 * (with Interest earned), labels.
 */
export async function createTestServices({
  calendar = new FakeCalendar(),
  rates = [],
  fresh = false,
  deviceAuth = new FakeDeviceAuth(),
  files = new FakeFileExporter(),
  notifier = new FakeNotifier(),
  backend = null,
  connectivity = new StaticConnectivity(),
  clipboard = new FakeClipboard(),
  installId,
}: Options = {}): Promise<Services> {
  const install = installId === undefined ? undefined : Promise.resolve(installId);
  const ids = new SequentialIds('id');
  const clock = new FakeClock();
  const db = createTestDatabase();
  const repos = createSqliteRepositories(db, { clock, ids });
  // This iPhone's Banxico cache (rates don't sync: each iPhone fetches its own).
  for (const rate of rates)
    db.insert(fxRates)
      .values({ ...rate, source: 'banxico', updatedAt: 0 })
      .run();
  if (fresh)
    return bindServices(repos, {
      ids,
      calendar,
      clock,
      deviceAuth,
      files,
      notifier,
      backend,
      connectivity,
      clipboard,
      installId: install,
    });
  const card = anAccount({ id: TEST_CARD, name: 'BBVA Oro', type: 'credit_card', sortOrder: 3 });
  for (const account of [...SCENARIO_ACCOUNTS, card]) await repos.accounts.saveAccount(account);
  for (const category of [...SCENARIO_CATEGORIES, INTEREST_EARNED, ...MOVEMENT_LABELS]) {
    await repos.categories.saveCategory(category);
  }
  return bindServices(repos, {
    ids,
    calendar,
    clock,
    deviceAuth,
    files,
    notifier,
    backend,
    connectivity,
    clipboard,
    installId: install,
  });
}
