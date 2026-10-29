import '@/shared/i18n';

import { Stack } from 'expo-router';

import { ToastProvider } from '@/ui';

export default function RootLayout() {
  return (
    <ToastProvider>
      <Stack />
    </ToastProvider>
  );
}
