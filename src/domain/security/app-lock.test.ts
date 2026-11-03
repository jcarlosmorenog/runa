import { locksOnReturn } from './app-lock';

describe('App lock · Require after (Flow 9 D)', () => {
  test('Immediately locks on any return; 5 min only after 5 minutes away; off never', () => {
    expect(locksOnReturn({ enabled: true, requireAfter: 0 }, 1)).toBe(true);
    expect(locksOnReturn({ enabled: true, requireAfter: 300 }, 299_999)).toBe(false);
    expect(locksOnReturn({ enabled: true, requireAfter: 300 }, 300_000)).toBe(true);
    expect(locksOnReturn({ enabled: false, requireAfter: 0 }, 900_000)).toBe(false);
  });
});
