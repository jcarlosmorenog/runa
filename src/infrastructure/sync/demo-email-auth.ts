import type { AuthUser, EmailAuth, Query, SendCodeResult, VerifyCodeResult } from '@/domain/ports';

/** The code the demo backend and tests accept. */
export const DEMO_CODE = '123456';

/**
 * Email sign-in in memory: any email gets a code, only DEMO_CODE verifies. For tests and the
 * development demo backend (no Supabase project yet); never in a release build.
 */
export class DemoEmailAuth implements EmailAuth {
  private current: AuthUser | null;
  private readonly listeners = new Set<(user: AuthUser | null) => void>();
  private readonly query: Query<AuthUser | null> = {
    get: async () => this.current,
    observe: (listener) => {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    },
  };
  /** The next calls answer this instead (offline, rate limit). */
  failure: 'offline' | 'rate_limited' | null = null;
  readonly sent: string[] = [];

  constructor(signedIn: AuthUser | null = null) {
    this.current = signedIn;
  }

  user(): Query<AuthUser | null> {
    return this.query;
  }

  async sendCode(email: string): Promise<SendCodeResult> {
    if (this.failure) return this.failure;
    this.sent.push(email);
    return 'sent';
  }

  async verifyCode(email: string, code: string): Promise<VerifyCodeResult> {
    if (this.failure === 'offline') return 'offline';
    if (code !== DEMO_CODE) return 'invalid';
    this.set({ id: `user-${email}`, email, createdAt: Date.UTC(2026, 9, 12) });
    return 'ok';
  }

  async signOut(): Promise<void> {
    this.set(null);
  }

  private set(user: AuthUser | null): void {
    this.current = user;
    for (const listener of [...this.listeners]) listener(user);
  }
}
