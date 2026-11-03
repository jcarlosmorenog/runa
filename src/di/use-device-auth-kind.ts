import { useEffect, useState } from 'react';

import type { DeviceAuthKind } from '@/domain/ports';

import { useServices } from './services-provider';

/** Face ID / Touch ID / passcode on this iPhone (null while asking): App lock labels follow it. */
export function useDeviceAuthKind(): DeviceAuthKind | null {
  const { deviceAuth } = useServices();
  const [kind, setKind] = useState<DeviceAuthKind | null>(null);
  useEffect(() => {
    let active = true;
    void deviceAuth.kind().then((next) => active && setKind(next));
    return () => {
      active = false;
    };
  }, [deviceAuth]);
  return kind;
}
