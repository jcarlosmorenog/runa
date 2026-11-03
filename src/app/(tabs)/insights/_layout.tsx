import { Stack } from 'expo-router';

import { useT } from '@/shared/i18n';
import { useTheme } from '@/ui';

export default function InsightsLayout() {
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
      <Stack.Screen name="index" options={{ headerShown: false, title: t('insights.title') }} />
      <Stack.Screen name="category" options={{ title: '' }} />
      <Stack.Screen name="categories" options={{ title: t('insights.allCategories') }} />
      <Stack.Screen name="entries" options={{ title: '' }} />
      <Stack.Screen name="upcoming" options={{ title: t('insights.upcomingAll') }} />
      <Stack.Screen
        name="months"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: [0.5, 1],
          sheetGrabberVisible: true,
          title: t('insights.pickMonth'),
          headerStyle: { backgroundColor: colors.surface },
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
    </Stack>
  );
}
