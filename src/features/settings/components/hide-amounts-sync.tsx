import { ImpactFeedbackStyle, impactAsync } from 'expo-haptics';
import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/di';
import { authPrompt } from '@/shared/auth-prompt';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

/**
 * Flow 9 E: keeps Hide amounts in step with the saved setting, hides revealed amounts again when
 * Runa leaves the foreground, and gives the amounts (tap → Face ID) and the ᚠ mark (long press →
 * hide / show) their actions. Renders nothing.
 */
export function HideAmountsSync() {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  const saved = useObservable(services.settings.setting('hideAmounts'));

  useEffect(() => {
    if (saved !== undefined) useHideAmounts.getState().setHidden(!!saved);
  }, [saved]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') useHideAmounts.getState().setRevealed(false);
    });
    return () => subscription.remove();
  }, []);

  const reveal = useEffectEvent(async () => {
    const result = await services.deviceAuth.authenticate(
      authPrompt(t, t('security.revealPrompt')),
    );
    if (result === 'success') useHideAmounts.getState().setRevealed(true);
  });

  const quickToggle = useEffectEvent(async () => {
    if (!useHideAmounts.getState().hidden) {
      await services.hideAmounts();
      void impactAsync(ImpactFeedbackStyle.Light);
      toast.show({ message: t('security.amountsHidden'), icon: 'eye-off' });
      return;
    }
    const result = await services.showAmounts(authPrompt(t, t('security.revealPrompt')));
    if (result === 'success') toast.show({ message: t('security.amountsShown'), icon: 'eye' });
  });

  useEffect(() => {
    useHideAmounts.getState().setActions({
      reveal: () => void reveal(),
      quickToggle: () => void quickToggle(),
    });
    return () => useHideAmounts.getState().setActions({});
  }, []);

  return null;
}
