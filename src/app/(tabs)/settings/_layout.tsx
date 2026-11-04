import { Stack } from 'expo-router';

import { useT } from '@/shared/i18n';
import { useTheme } from '@/ui';

export default function SettingsLayout() {
  const { colors } = useTheme();
  const { t } = useT();
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.textPrimary },
        headerStyle: { backgroundColor: colors.screenBg },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.screenBg },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false, title: t('settings.title') }} />
      <Stack.Screen name="categories" options={{ title: t('categories.title') }} />
      <Stack.Screen name="recurring" options={{ title: t('recurring.title') }} />
      <Stack.Screen name="rates" options={{ title: t('rates.title') }} />
      <Stack.Screen name="app-lock" options={{ title: t('security.appLock') }} />
      <Stack.Screen name="export" options={{ title: t('export.title') }} />
      <Stack.Screen name="notifications" options={{ title: t('notifications.title') }} />
      <Stack.Screen name="theme" options={{ title: t('settings.theme') }} />
      <Stack.Screen name="uncategorized" options={{ title: t('categories.uncategorized') }} />
      <Stack.Screen name="sync" options={{ title: t('sync.title') }} />
      <Stack.Screen name="profile" options={{ title: t('sync.profile') }} />
      <Stack.Screen name="devices" options={{ title: t('devices.title') }} />
    </Stack>
  );
}
