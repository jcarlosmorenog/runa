import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { secureSessionStorage } from './secure-session-storage';

/**
 * The Supabase client: session in the Keychain, token refresh only while Runa is in the
 * foreground (Expo · Using Supabase). Only the URL and publishable key ship in the app; RLS
 * keeps the data private.
 */
export function createSupabaseClient(url: string, publishableKey: string): SupabaseClient {
  const client = createClient(url, publishableKey, {
    auth: {
      storage: secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void client.auth.startAutoRefresh();
    else void client.auth.stopAutoRefresh();
  });
  return client;
}
