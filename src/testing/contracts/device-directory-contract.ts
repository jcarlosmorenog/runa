import type { DeviceDirectory } from '@/domain/ports';
import { SyncError } from '@/domain/sync';

/**
 * Flow 9 J, for every DeviceDirectory (Supabase RPCs and the in-memory server): signed-in devices
 * are listed, check-in stamps the last sync, a device signed out elsewhere learns it on check-in
 * and comes back by signing in again.
 */
export function describeDeviceDirectoryContract(
  name: string,
  create: () => Promise<{ devices: DeviceDirectory; fail: (code: SyncError['code']) => void }>,
) {
  const phone = { id: 'install-phone', name: 'iPhone 18 Pro' };
  const ipad = { id: 'install-ipad', name: 'iPad Pro' };

  describe(`${name} (DeviceDirectory contract)`, () => {
    test('signed-in devices are listed; check-in stamps the last sync', async () => {
      const { devices } = await create();
      await devices.register(phone);
      await devices.register(ipad);
      expect(await devices.checkIn(phone)).toEqual({ signedOut: false });
      const list = await devices.list();
      expect(list.map((d) => d.id).sort()).toEqual([ipad.id, phone.id]);
      const listed = list.find((d) => d.id === phone.id)!;
      expect(listed).toMatchObject({ name: phone.name });
      expect(listed.lastSyncedAt).toEqual(expect.any(Number));
      expect(listed.signedInAt).toEqual(expect.any(Number));
      expect(list[0]!.id).toBe(phone.id);
    });

    test('a device signed out elsewhere learns it on check-in; signing in brings it back', async () => {
      const { devices } = await create();
      await devices.register(phone);
      await devices.register(ipad);
      await devices.signOut(ipad.id);
      expect((await devices.list()).map((d) => d.id)).toEqual([phone.id]);
      expect(await devices.checkIn(ipad)).toEqual({ signedOut: true });
      expect(await devices.checkIn(phone)).toEqual({ signedOut: false });
      await devices.register(ipad);
      expect(await devices.checkIn(ipad)).toEqual({ signedOut: false });
      expect((await devices.list()).map((d) => d.id).sort()).toEqual([ipad.id, phone.id]);
    });

    test('a device that never registered appears on its first check-in', async () => {
      const { devices } = await create();
      expect(await devices.checkIn(phone)).toEqual({ signedOut: false });
      expect((await devices.list()).map((d) => d.id)).toEqual([phone.id]);
    });

    test('failures throw a SyncError with their code', async () => {
      const { devices, fail } = await create();
      fail('offline');
      await expect(devices.list()).rejects.toMatchObject({ code: 'offline' });
      await expect(devices.list()).rejects.toBeInstanceOf(SyncError);
    });
  });
}
