import { FakeClock } from '@/testing/fakes/fake-clock';

import { UuidV7Generator, uuidV7 } from './uuid-v7';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuidV7', () => {
  test('encodes the timestamp, version and variant (RFC 9562)', () => {
    const id = uuidV7(0x0192_8c3e_1a2b, new Uint8Array(10).fill(0xff));
    expect(id).toBe('01928c3e-1a2b-7fff-bfff-ffffffffffff');
    expect(id).toMatch(UUID_V7);
  });

  test('ids sort by creation time', () => {
    const clock = new FakeClock();
    const ids = new UuidV7Generator(clock, () => new Uint8Array(10).fill(0xaa));
    const first = ids.next();
    clock.advance(1);
    const second = ids.next();
    expect(first < second).toBe(true);
  });
});
