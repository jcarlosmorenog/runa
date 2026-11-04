import type { SupabaseClient } from '@supabase/supabase-js';

import type { DeviceDirectory, SignedInDevice } from '@/domain/ports';

import { callRpc } from './supabase-rpc';

type WireDevice = {
  id: string;
  name: string;
  signed_in_at: number;
  last_synced_at: number | null;
};

/** DeviceDirectory over the device RPCs (supabase/migrations, Flow 9 J). */
export class SupabaseDeviceDirectory implements DeviceDirectory {
  constructor(private readonly client: SupabaseClient) {}

  async register(device: { id: string; name: string }): Promise<void> {
    await callRpc(this.client, 'register_device', {
      device_id: device.id,
      device_name: device.name,
    });
  }

  async checkIn(device: { id: string; name: string }): Promise<{ signedOut: boolean }> {
    const signedOut = await callRpc<boolean>(this.client, 'check_in_device', {
      device_id: device.id,
      device_name: device.name,
    });
    return { signedOut };
  }

  async list(): Promise<readonly SignedInDevice[]> {
    const rows = await callRpc<WireDevice[]>(this.client, 'list_devices');
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      signedInAt: Number(row.signed_in_at),
      lastSyncedAt: row.last_synced_at === null ? null : Number(row.last_synced_at),
    }));
  }

  async signOut(id: string): Promise<void> {
    await callRpc(this.client, 'sign_out_device', { device_id: id });
  }
}
