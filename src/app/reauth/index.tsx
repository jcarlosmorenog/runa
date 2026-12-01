import { router } from 'expo-router';

import { SignInScreen } from '@/features/setup';

/** Flow 9 L: signing in again with the email used on this iPhone (locked). */
export default function ReauthRoute() {
  return (
    <SignInScreen
      locked
      onSent={(email) => router.push({ pathname: '/reauth/verify', params: { email } })}
      onSignOut={() => router.push('/sign-out')}
    />
  );
}
