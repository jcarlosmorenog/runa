import type { DeviceDirectory, SignedInDevice } from '@/domain/ports';

/** This install as the server knows it (Flow 9 J). */
export type ThisDevice = {
  devices: DeviceDirectory;
  /** `Settings.installId`. */
  installId: () => Promise<string>;
  /** The model, e.g. "iPhone 18 Pro". */
  name: string;
};

const identity = async (device: ThisDevice) => ({
  id: await device.installId(),
  name: device.name,
});

/** After a code is verified: listed as signed in (again). */
export async function registerThisDevice(device: ThisDevice): Promise<void> {
  await device.devices.register(await identity(device));
}

/** Before a sync: `signedOut` = another device signed this one out, so it must clear itself. */
export async function checkInThisDevice(device: ThisDevice): Promise<{ signedOut: boolean }> {
  return device.devices.checkIn(await identity(device));
}

/** Flow 9 J · the list, with which one is this iPhone. Throws a SyncError (e.g. offline). */
export async function listDevices(
  device: ThisDevice,
): Promise<{ devices: readonly SignedInDevice[]; thisId: string }> {
  const [devices, thisId] = await Promise.all([device.devices.list(), device.installId()]);
  return { devices, thisId };
}

/** Flow 9 J · Sign out this device: it is cleared the next time it opens. */
export async function signOutDevice(device: ThisDevice, id: string): Promise<void> {
  await device.devices.signOut(id);
}
