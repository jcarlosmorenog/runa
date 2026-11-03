/** iOS notification permission for Runa (Flow 9 F). */
export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

/** One local notification at an instant; a tap opens `url` (an app route). */
export type LocalNotification = {
  readonly id: string;
  readonly at: number;
  readonly title: string;
  readonly body: string;
  readonly url: string;
};

/** Local reminders scheduled on this iPhone; they work offline (Flow 9 F). */
export interface Notifier {
  permission(): Promise<NotificationPermission>;
  requestPermission(): Promise<NotificationPermission>;
  /** Replaces every pending reminder with these. */
  replaceAll(notifications: readonly LocalNotification[]): Promise<void>;
  /** Taps on a reminder (also the one that launched the app); returns the unsubscribe. */
  onOpen(listener: (url: string) => void): () => void;
}
