import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import {
  disableAppLock,
  enableAppLock,
  hideAmounts,
  setRequireAfter,
  showAmounts,
} from './app-lock';

const PROMPT = { message: 'Unlock Runa', fallback: 'Use passcode', cancel: 'Cancel' };

function setup(next: ConstructorParameters<typeof FakeDeviceAuth>[1] = 'success') {
  const repos = createSqliteTestRepositories();
  const deviceAuth = new FakeDeviceAuth('face_id', next);
  return { settings: repos.settings, deviceAuth };
}

describe('App lock (Flow 9 D)', () => {
  test('on asks Face ID once; Require after stays when it goes off and on again', async () => {
    const deps = setup();
    expect(await enableAppLock(deps, PROMPT)).toBe('success');
    expect(deps.deviceAuth.prompts).toBe(1);
    expect(await deps.settings.getSetting('appLock')).toEqual({ enabled: true, requireAfter: 60 });
    await setRequireAfter(deps, 300);
    await disableAppLock(deps);
    expect(await deps.settings.getSetting('appLock')).toEqual({
      enabled: false,
      requireAfter: 300,
    });
    await enableAppLock(deps, PROMPT);
    expect(await deps.settings.getSetting('appLock')).toEqual({ enabled: true, requireAfter: 300 });
  });

  test('a cancelled or unavailable Face ID leaves it off', async () => {
    const deps = setup('cancelled');
    expect(await enableAppLock(deps, PROMPT)).toBe('cancelled');
    deps.deviceAuth.next = 'unavailable';
    expect(await enableAppLock(deps, PROMPT)).toBe('unavailable');
    expect(await deps.settings.getSetting('appLock')).toBeNull();
  });

  test('Hide amounts (Flow 9 E): on right away; off only after Face ID', async () => {
    const deps = setup('cancelled');
    await hideAmounts(deps);
    expect(deps.deviceAuth.prompts).toBe(0);
    expect(await showAmounts(deps, PROMPT)).toBe('cancelled');
    expect(await deps.settings.getSetting('hideAmounts')).toBe(true);
    deps.deviceAuth.next = 'success';
    await showAmounts(deps, PROMPT);
    expect(await deps.settings.getSetting('hideAmounts')).toBe(false);
  });
});
