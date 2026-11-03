import type { useT } from './i18n';

type Translate = ReturnType<typeof useT>['t'];

/** The Face ID prompt's copy: why it asks, the passcode fallback and Cancel (Flow 9 D). */
export function authPrompt(t: Translate, message: string) {
  return { message, fallback: t('security.usePasscode'), cancel: t('security.cancel') };
}
