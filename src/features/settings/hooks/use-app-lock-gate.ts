import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/di';
import type { DeviceAuthResult } from '@/domain/ports';
import { type AppLock, locksOnReturn } from '@/domain/security';
import { authPrompt } from '@/shared/auth-prompt';
import { useT } from '@/shared/i18n';

/** prompting: Face ID is up · retry: cancelled, Try again · failed: not recognized. */
export type UnlockPhase = 'prompting' | 'retry' | 'failed';

/**
 * Flow 9 D · App lock: locked on launch and when Runa comes back after Require after; covered
 * whenever it leaves the foreground (app switcher). The Face ID prompt itself makes the app
 * inactive, so state changes are ignored while it is up. `lock` is the loaded setting; the gate
 * mounts once it is known, so launch starts locked without a flash.
 */
export function useAppLockGate(lock: AppLock | null) {
  const services = useServices();
  const { t } = useT();
  const [launchLocked] = useState(() => !!lock?.enabled);
  const [locked, setLocked] = useState(launchLocked);
  const [covered, setCovered] = useState(false);
  const [phase, setPhase] = useState<UnlockPhase>('prompting');
  const lockedNow = useRef(launchLocked);
  const authenticating = useRef(false);
  const leftAt = useRef<number | null>(null);

  function lockNow(next: boolean) {
    lockedNow.current = next;
    setLocked(next);
  }

  function settle(result: DeviceAuthResult) {
    authenticating.current = false;
    if (result === 'success') {
      lockNow(false);
      setCovered(false);
    } else {
      setPhase(result === 'failed' || result === 'lockout' ? 'failed' : 'retry');
    }
  }

  function unlock() {
    if (authenticating.current) return;
    authenticating.current = true;
    services.deviceAuth
      .authenticate(authPrompt(t, t('security.unlockPrompt')))
      .then(settle, () => settle('failed'));
  }

  const onAppState = useEffectEvent((state: string) => {
    if (authenticating.current) return;
    if (state === 'active') {
      const away = leftAt.current;
      leftAt.current = null;
      setCovered(false);
      if (!lockedNow.current && away !== null && lock && locksOnReturn(lock, Date.now() - away)) {
        lockNow(true);
      }
      if (lockedNow.current) retry();

      return;
    }
    if (state === 'background' && leftAt.current === null) leftAt.current = Date.now();
    if (lock?.enabled) setCovered(true);
  });

  /** Try again / Use passcode, and every return while locked. */
  function retry() {
    setPhase('prompting');
    unlock();
  }

  const onLaunch = useEffectEvent(() => {
    if (launchLocked) unlock();
  });
  useEffect(() => onLaunch(), []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', onAppState);
    return () => subscription.remove();
  }, []);

  return { locked, covered, phase, retry };
}
