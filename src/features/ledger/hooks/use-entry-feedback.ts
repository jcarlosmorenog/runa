import { NotificationFeedbackType, notificationAsync } from 'expo-haptics';
import { Keyboard } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

/** What every quick add does after saving: haptic, keyboard down, toast with Undo (Flow 2 B). */
export function useEntryFeedback() {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  function saved(message: string, undo: () => Promise<void>) {
    Keyboard.dismiss();
    void notificationAsync(NotificationFeedbackType.Success);
    toast.show({ message, action: { label: t('quickAdd.undo'), onPress: () => void undo() } });
  }
  return {
    saved(message: string, transactionId: string) {
      saved(message, () => services.deleteEntry(transactionId));
    },
    /** Undo removes the whole series. */
    savedSeries(message: string, scheduleId: string) {
      saved(message, () => services.deleteSeries(scheduleId));
    },
    failed() {
      void notificationAsync(NotificationFeedbackType.Error);
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
    },
  };
}
