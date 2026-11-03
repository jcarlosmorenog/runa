import { type Href, router } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/di';
import { useObservable } from '@/shared/use-observable';

import { useReminderCopy } from '../hooks/use-reminder-copy';

/**
 * Flow 9 F: re-plans the local reminders whenever data or reminder settings change (and when
 * Runa comes back, for a new day), and opens the right screen when one is tapped. Renders nothing.
 */
export function RemindersSync() {
  const services = useServices();
  const copy = useReminderCopy();
  // Any write re-runs this query: a cheap "data changed" signal.
  const balances = useObservable(services.ledger.accountBalances());
  const reminders = useObservable(services.settings.setting('reminders'));
  const hidden = useObservable(services.settings.setting('hideAmounts'));

  const reschedule = useEffectEvent(() => {
    void services.scheduleReminders(copy);
  });

  useEffect(() => {
    const timer = setTimeout(reschedule, 800);
    return () => clearTimeout(timer);
  }, [balances, reminders, hidden]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') reschedule();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => services.notifier.onOpen((url) => router.push(url as Href)), [services]);

  return null;
}
