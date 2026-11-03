import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { createAppServices } from '@/di/app-services';
import { ServicesProvider } from '@/di';
import { AppLockGate, HideAmountsSync, RemindersSync, ThemeSync } from '@/features/settings';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { HeaderButton, KeyboardDoneBar, ToastProvider, useTheme } from '@/ui';

export default function RootLayout() {
  const [services] = useState(createAppServices);
  const { colors } = useTheme();
  const { t } = useT();
  // undefined while loading; null until Flow 1 setup ends on this device.
  const setupCompletedAt = useObservable(services.settings.setting('setupCompletedAt'));
  const ready = setupCompletedAt != null;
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
          {setupCompletedAt !== undefined && (
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Protected guard={!ready}>
                <Stack.Screen name="setup/index" />
                <Stack.Screen
                  name="setup/account"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
              </Stack.Protected>
              <Stack.Protected guard={ready}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="entry/[id]"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.screenBg },
                  }}
                />
                <Stack.Screen
                  name="account/edit"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/adjust"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.6, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/archive"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.45],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/extra-payment"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.75, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/loan-terms"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.6, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="rate/new"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.6, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                {/* Modals, not sheets: after the keyboard a form sheet's content covers its header. */}
                <Stack.Screen
                  name="account/buy"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/revalue"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/sell"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/move"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/revalue-asset"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/sell-asset"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/repayment"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/lend-more"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/statement-amount"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.6, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="confirm"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.screenBg },
                  }}
                />
                <Stack.Screen name="review" options={{ ...sheet, title: t('review.title') }} />
                <Stack.Screen
                  name="repeat"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.screenBg },
                  }}
                />
                <Stack.Screen
                  name="set-aside"
                  options={{
                    ...sheet,
                    title: t('insights.setAsideTitle'),
                    headerStyle: { backgroundColor: colors.surface },
                    headerRight: () => (
                      <HeaderButton
                        label={t('insights.done')}
                        onPress={() => router.back()}
                        testID="set-aside-done"
                      />
                    ),
                    sheetAllowedDetents: [0.75, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="pay-card"
                  options={{
                    ...sheet,
                    headerShown: false,
                    sheetAllowedDetents: [0.7, 1],
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="asset-purchase"
                  options={{
                    presentation: 'modal',
                    gestureEnabled: false,
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="purchase/[id]"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
                  }}
                />
                <Stack.Screen
                  name="account/new"
                  options={{
                    presentation: 'modal',
                    contentStyle: { backgroundColor: colors.surface },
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
                <Stack.Screen
                  name="pick-account"
                  options={{ ...sheet, title: t('pickers.account') }}
                />
                <Stack.Screen
                  name="pick-label"
                  options={{ ...sheet, sheetAllowedDetents: [0.45, 1], title: t('pickers.label') }}
                />
                <Stack.Screen
                  name="pick-category"
                  options={{ ...sheet, title: t('pickers.category') }}
                />
              </Stack.Protected>
            </Stack>
          )}
          <KeyboardDoneBar label={t('pickers.done')} />
          {setupCompletedAt !== undefined && <AppLockGate />}
          <HideAmountsSync />
          <ThemeSync />
          {ready && <RemindersSync />}
        </ToastProvider>
      </ServicesProvider>
    </GestureHandlerRootView>
  );
}
