import { InMemorySyncServer, syncDevice } from '@/testing/sync-devices';
import { SequentialIds } from '@/testing/fakes/sequential-ids';

import { ensureInstallId } from './session';

describe('install id (the Keychain session belongs to one install)', () => {
  test('made once, then the same on every launch', async () => {
    const { repos } = syncDevice(new InMemorySyncServer(), 'a');
    const ids = new SequentialIds('install');
    const first = await ensureInstallId({ settings: repos.settings, ids });
    expect(await ensureInstallId({ settings: repos.settings, ids })).toBe(first);
  });

  test('Sign out erases this iPhone but keeps the install id', async () => {
    const { repos } = syncDevice(new InMemorySyncServer(), 'a');
    const ids = new SequentialIds('install');
    const id = await ensureInstallId({ settings: repos.settings, ids });
    await repos.settings.saveSetting('signedInEmail', 'owner@runa.app');
    await repos.sync.eraseAll();
    expect(await repos.settings.getSetting('signedInEmail')).toBeNull();
    expect(await repos.settings.getSetting('installId')).toBe(id);
  });
});
