import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useServices } from '@/di';
import type { SignedInDevice } from '@/domain/ports';
import { SyncError } from '@/domain/sync';

type DevicesState =
  | { status: 'loading' }
  | { status: 'ready'; devices: readonly SignedInDevice[]; thisId: string }
  | { status: 'offline' | 'error' };

/** Flow 9 J: the signed-in devices, loaded each time the screen shows (they live on the server). */
export function useDevices() {
  const services = useServices();
  const [state, setState] = useState<DevicesState>({ status: 'loading' });

  const load = useCallback(async () => {
    try {
      const list = await services.listDevices();
      setState(list ? { status: 'ready', ...list } : { status: 'error' });
    } catch (error) {
      const offline = error instanceof SyncError && error.code === 'offline';
      setState({ status: offline ? 'offline' : 'error' });
    }
  }, [services]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function signOut(id: string) {
    await services.signOutDevice(id);
    await load();
  }

  return { state, reload: load, signOut };
}
