import { router } from 'expo-router';

import { SignInScreen } from '@/features/setup';

/** Flow 1 · 1: first sign-in or after Sign out. */
export default function SignInRoute() {
  return (
    <SignInScreen
      onSent={(email) => router.push({ pathname: '/sign-in/verify', params: { email } })}
    />
  );
}
