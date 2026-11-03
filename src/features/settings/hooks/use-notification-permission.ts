import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/di';
import type { NotificationPermission } from '@/domain/ports';

/** iOS permission for reminders, checked again when Runa comes back (e.g. from iOS Settings). */
export function useNotificationPermission() {
  const { notifier } = useServices();
  const [status, setStatus] = useState<NotificationPermission | null>(null);

  useEffect(() => {
    let active = true;
    const check = () => void notifier.permission().then((next) => active && setStatus(next));
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [notifier]);

  async function request() {
    setStatus(await notifier.requestPermission());
  }

  return { status, request };
}
