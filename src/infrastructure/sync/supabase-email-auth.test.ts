import type { SupabaseClient } from '@supabase/supabase-js';

import { SupabaseEmailAuth } from './supabase-email-auth';

/** Supabase's answer to a wrong and to an expired code alike (seen live on runa-dev). */
const REFUSED = { message: 'Token has expired or is invalid', status: 403, name: 'AuthApiError' };

function fakeClient() {
  return {
    auth: {
      signInWithOtp: async () => ({ error: null }),
      verifyOtp: async () => ({ error: REFUSED }),
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  } as unknown as SupabaseClient;
}

test('Flow 1 · 2: a refused code reads wrong while it is fresh, expired after 10 minutes', async () => {
  let now = 0;
  const auth = new SupabaseEmailAuth(fakeClient(), () => now);
  await auth.sendCode('owner@runa.app');
  now = 9 * 60_000;
  expect(await auth.verifyCode('owner@runa.app', '123456')).toBe('invalid');
  now = 10 * 60_000;
  expect(await auth.verifyCode('owner@runa.app', '123456')).toBe('expired');
});

test('a code from before this launch reads wrong (its age is unknown)', async () => {
  const auth = new SupabaseEmailAuth(fakeClient(), () => 0);
  expect(await auth.verifyCode('owner@runa.app', '123456')).toBe('invalid');
});
