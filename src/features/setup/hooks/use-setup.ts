import { useEffect } from 'react';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type SetupProgress, initialSetupProgress } from '@/domain/setup';

import { useSetupStore } from '../state/setup-store';

/**
 * The setup progress: loaded once from the device (so a closed app reopens at the same step) and
 * saved after every change.
 */
export function useSetup() {
  const services = useServices();
  const progress = useSetupStore((s) => s.progress);

  useEffect(() => {
    if (useSetupStore.getState().progress) return;
    let active = true;
    void services.settings.getSetting('setupProgress').then((saved) => {
      if (active) useSetupStore.getState().load(saved ?? initialSetupProgress(BASE_CURRENCY));
    });
    return () => {
      active = false;
    };
  }, [services.settings]);

  function update(patch: Partial<SetupProgress>) {
    useSetupStore.getState().update(patch);
    const next = useSetupStore.getState().progress;
    if (next) void services.saveSetupProgress(next);
  }

  return { progress, update };
}
