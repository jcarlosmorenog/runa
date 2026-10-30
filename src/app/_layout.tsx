import { Stack } from 'expo-router';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { createAppServices } from '@/di/app-services';
import { ServicesProvider } from '@/di';
import { useT } from '@/shared/i18n';
import { KeyboardDoneBar, ToastProvider, useTheme } from '@/ui';

export default function RootLayout() {
  const [services] = useState(createAppServices);
  const { colors } = useTheme();
  const { t } = useT();
  const sheet = {
    presentation: 'formSheet',
    sheetAllowedDetents: [0.6, 1] as number[],
    sheetGrabberVisible: true,
    headerShown: true,
    headerStyle: { backgroundColor: colors.screenBg },
    headerTintColor: colors.textPrimary,
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.screenBg },
  } as const;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ServicesProvider services={services}>
        <ToastProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="entry/[id]"
              options={{
                presentation: 'modal',
                contentStyle: { backgroundColor: colors.screenBg },
              }}
            />
            <Stack.Screen
              name="category/new"
              options={{
                presentation: 'modal',
                contentStyle: { backgroundColor: colors.screenBg },
              }}
            />
            <Stack.Screen
              name="category/[id]"
              options={{
                presentation: 'modal',
                contentStyle: { backgroundColor: colors.screenBg },
              }}
            />
            <Stack.Screen
              name="category/icons"
              options={{
                ...sheet,
                sheetAllowedDetents: [0.7, 1],
                title: t('categories.moreIcons'),
              }}
            />
            <Stack.Screen
              name="category/move"
              options={{ ...sheet, title: t('categories.moveTitle') }}
            />
            <Stack.Screen name="pick-account" options={{ ...sheet, title: t('pickers.account') }} />
            <Stack.Screen
              name="pick-label"
              options={{ ...sheet, sheetAllowedDetents: [0.45, 1], title: t('pickers.label') }}
            />
            <Stack.Screen
              name="pick-category"
              options={{ ...sheet, title: t('pickers.category') }}
            />
          </Stack>
          <KeyboardDoneBar label={t('pickers.done')} />
        </ToastProvider>
      </ServicesProvider>
    </GestureHandlerRootView>
  );
}
