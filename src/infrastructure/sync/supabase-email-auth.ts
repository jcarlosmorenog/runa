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

/** `auth.email.otp_expiry` in supabase/config.toml. */
const CODE_LIFETIME_MS = 600_000;

/**
 * Email OTP over Supabase Auth (R1): sign-ups are off, so `shouldCreateUser: false`; any refusal
 * other than rate limits still reads "sent" (Flow 1 · 1 never says who is invited). Tested live
 * against runa-dev (`pnpm test:supabase`).
 */
export class SupabaseEmailAuth implements EmailAuth {
  private readonly query: Query<AuthUser | null>;
  /** When each email's last code went out, to tell a typo from an expired code. */
  private readonly sentAt = new Map<string, number>();

  constructor(
    private readonly client: SupabaseClient,
    private readonly now: () => number = Date.now,
  ) {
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
    if (!error) {
      this.sentAt.set(email, this.now());
      return 'sent';
    }
    if (isNetwork(error)) return 'offline';
    if (error.status === 429) return 'rate_limited';
    return 'sent';
  }

  async verifyCode(email: string, code: string): Promise<VerifyCodeResult> {
    const { error } = await this.client.auth.verifyOtp({ email, token: code, type: 'email' });
    if (!error) return 'ok';
    if (isNetwork(error)) return 'offline';
    if (error.status === 429) return 'locked';
    // Supabase answers "Token has expired or is invalid" to both: only the age of the code tells.
    const sentAt = this.sentAt.get(email);
    return sentAt !== undefined && this.now() - sentAt >= CODE_LIFETIME_MS ? 'expired' : 'invalid';
  }

  async signOut(): Promise<void> {
    // This iPhone only: other devices stay signed in (Flow 9 J handles those).
    await this.client.auth.signOut({ scope: 'local' });
  }
}
