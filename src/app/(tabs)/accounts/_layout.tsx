import { Stack } from 'expo-router';

import { useT } from '@/shared/i18n';
import { useTheme } from '@/ui';

export default function AccountsLayout() {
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
      <Stack.Screen name="index" options={{ headerShown: false, title: t('accounts.title') }} />
      <Stack.Screen name="[id]" options={{ title: '' }} />
      <Stack.Screen name="statement" options={{ title: '' }} />
      <Stack.Screen name="msi" options={{ title: '' }} />
      <Stack.Screen name="amortization" options={{ title: '' }} />
    </Stack>
  );
}
