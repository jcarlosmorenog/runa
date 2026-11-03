import type { Session, SupabaseClient } from '@supabase/supabase-js';

import type { AuthUser, EmailAuth, Query, SendCodeResult, VerifyCodeResult } from '@/domain/ports';

type AuthError = { message: string; status?: number; name?: string } | null;

const isNetwork = (error: NonNullable<AuthError>) =>
  error.name === 'AuthRetryableFetchError' || /network|fetch/i.test(error.message);

const toUser = (session: Session | null): AuthUser | null =>
  session?.user.email
    ? {
        id: session.user.id,
        email: session.user.email,
        createdAt: Date.parse(session.user.created_at),
      }
    : null;

/**
 * Email OTP over Supabase Auth (R1): sign-ups are off, so `shouldCreateUser: false`; any refusal
 * other than rate limits still reads "sent" (Flow 1 · 1 never says who is invited). Not yet run
 * against a real project (Build plan §7).
 */
export class SupabaseEmailAuth implements EmailAuth {
  private readonly query: Query<AuthUser | null>;

  constructor(private readonly client: SupabaseClient) {
    this.query = {
      get: async () => toUser((await client.auth.getSession()).data.session),
      observe: (listener) => {
        const { data } = client.auth.onAuthStateChange((_event, session) =>
          listener(toUser(session)),
        );
        return () => data.subscription.unsubscribe();
      },
    };
  }

  user(): Query<AuthUser | null> {
    return this.query;
  }

  async sendCode(email: string): Promise<SendCodeResult> {
    const { error } = await this.client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (!error) return 'sent';
    if (isNetwork(error)) return 'offline';
    if (error.status === 429) return 'rate_limited';
    return 'sent';
  }

  async verifyCode(email: string, code: string): Promise<VerifyCodeResult> {
    const { error } = await this.client.auth.verifyOtp({ email, token: code, type: 'email' });
    if (!error) return 'ok';
    if (isNetwork(error)) return 'offline';
    if (error.status === 429) return 'locked';
    if (/expired/i.test(error.message)) return 'expired';
    return 'invalid';
  }

  async signOut(): Promise<void> {
    // This iPhone only: other devices stay signed in (Flow 9 J handles those).
    await this.client.auth.signOut({ scope: 'local' });
  }
}
