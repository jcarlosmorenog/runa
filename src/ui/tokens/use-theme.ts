import { useColorScheme } from 'react-native';

import { type ColorScheme, type ThemeColors, themeColors } from './colors';

export type Theme = { readonly scheme: ColorScheme; readonly colors: ThemeColors };

/** Colors for the system appearance (light or dark). */
export function useTheme(): Theme {
  const scheme: ColorScheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { scheme, colors: themeColors[scheme] };
}
