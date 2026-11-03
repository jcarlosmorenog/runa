import {
  SchedulableTriggerInputTypes,
  addNotificationResponseReceivedListener,
  cancelAllScheduledNotificationsAsync,
  getLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationHandler,
} from 'expo-notifications';

import type { LocalNotification, NotificationPermission, Notifier } from '@/domain/ports';

const urlOf = (data: unknown) =>
  typeof data === 'object' && data && 'url' in data && typeof data.url === 'string'
    ? data.url
    : null;

/** Local notifications through expo-notifications (no push: remote notifications are off). */
export class LocalNotifications implements Notifier {
  constructor() {
    // Reminders that fire while Runa is open still show as a banner.
    setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }

  async permission(): Promise<NotificationPermission> {
    return (await getPermissionsAsync()).status as NotificationPermission;
  }

  async requestPermission(): Promise<NotificationPermission> {
    return (await requestPermissionsAsync()).status as NotificationPermission;
  }

  async replaceAll(notifications: readonly LocalNotification[]): Promise<void> {
    await cancelAllScheduledNotificationsAsync();
    for (const n of notifications) {
      await scheduleNotificationAsync({
        identifier: n.id,
        content: { title: n.title, body: n.body, data: { url: n.url } },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: n.at },
      });
    }
  }

  onOpen(listener: (url: string) => void): () => void {
    const launched = urlOf(getLastNotificationResponse()?.notification.request.content.data);
    if (launched) listener(launched);
    const subscription = addNotificationResponseReceivedListener((response) => {
      const url = urlOf(response.notification.request.content.data);
      if (url) listener(url);
    });
    return () => subscription.remove();
  }
}
