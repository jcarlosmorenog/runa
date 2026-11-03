import { useEffect } from 'react';
import { Appearance } from 'react-native';

import { useServices } from '@/di';
import { useObservable } from '@/shared/use-observable';

/** Flow 9 G: applies Theme to the whole app (native controls too); System follows the iPhone. */
export function ThemeSync() {
  const services = useServices();
  const theme = useObservable(services.settings.setting('theme'));
  useEffect(() => {
    if (theme === undefined) return;
    Appearance.setColorScheme(!theme || theme === 'system' ? 'auto' : theme);
  }, [theme]);
  return null;
}
