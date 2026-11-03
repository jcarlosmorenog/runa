import type { LocalNotification, NotificationPermission, Notifier } from '@/domain/ports';

/** Keeps the scheduled reminders; permission is whatever the test says. */
export class FakeNotifier implements Notifier {
  scheduled: readonly LocalNotification[] = [];
  requests = 0;
  private listeners: ((url: string) => void)[] = [];

  constructor(public status: NotificationPermission = 'granted') {}

  async permission() {
    return this.status;
  }

  async requestPermission() {
    this.requests += 1;
    if (this.status === 'undetermined') this.status = 'granted';
    return this.status;
  }

  async replaceAll(notifications: readonly LocalNotification[]) {
    this.scheduled = notifications;
  }

  onOpen(listener: (url: string) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /** A tap on a delivered reminder. */
  open(url: string) {
    for (const listener of this.listeners) listener(url);
  }
}
