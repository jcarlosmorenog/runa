import { createInstance } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { type Translations, en } from './en';
import { esMX } from './es-mx';
import { type AppLanguage, deviceLanguage } from './locale';

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: Translations };
  }
}

export const i18n = createInstance();

// Resources are bundled, so init finishes synchronously on import.
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, 'es-MX': { translation: esMX } },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

/** Translated copy plus the current app language (also the formatting locale). */
export function useT() {
  const { t, i18n: instance } = useTranslation();
  return { t, language: instance.language as AppLanguage };
}

export { type AppLanguage, appLanguageFor } from './locale';
