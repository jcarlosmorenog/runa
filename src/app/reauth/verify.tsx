import { router, useLocalSearchParams } from 'expo-router';

import { CodeScreen } from '@/features/setup';

/** Flow 9 L: back where you were; waiting changes sync. */
export default function ReauthCodeRoute() {
  const { email } = useLocalSearchParams<{ email: string }>();
  return <CodeScreen email={email} onVerified={() => router.dismissAll()} />;
}
