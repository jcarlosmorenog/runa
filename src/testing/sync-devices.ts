import { createSqliteRepositories } from '@/infrastructure/db';
import { InMemorySyncServer } from '@/infrastructure/sync/in-memory-sync-server';

import { FakeClock } from './fakes/fake-clock';
import { SequentialIds } from './fakes/sequential-ids';
import { createTestDatabase } from './sqlite-test-database';

export { InMemorySyncServer };
export { DEMO_CODE, DemoEmailAuth } from '@/infrastructure/sync/demo-email-auth';
export { StaticConnectivity } from '@/infrastructure/device/static-connectivity';

/** One iPhone for sync tests: its own SQLite database and clock, the shared server. */
export function syncDevice(server: InMemorySyncServer, name: string) {
  const clock = new FakeClock();
  const repos = createSqliteRepositories(createTestDatabase(), {
    clock,
    ids: new SequentialIds(name),
  });
  const deps = {
    outbox: repos.sync,
    inbox: repos.sync,
    transport: server,
    settings: repos.settings,
    clock,
  };
  return { repos, clock, deps };
}
