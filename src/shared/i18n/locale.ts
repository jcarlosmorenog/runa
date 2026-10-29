import { getLocales } from 'expo-localization';

export type AppLanguage = 'en' | 'es-MX';

/** The app speaks en and es-MX; any Spanish device locale gets es-MX, everything else en. */
export function appLanguageFor(languageCode: string | null | undefined): AppLanguage {
  return languageCode === 'es' ? 'es-MX' : 'en';
}

export function deviceLanguage(): AppLanguage {
  return appLanguageFor(getLocales()[0]?.languageCode);
}
