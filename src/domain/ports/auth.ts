import type { Query } from './ledger-queries';

/** The invited person signed in on this iPhone (R1: one user, email code only). */
export type AuthUser = {
  readonly id: string;
  readonly email: string;
  /** Profile · Member since (epoch ms). */
  readonly createdAt: number;
};

/** Flow 1 · 1: never says whether the email is invited. */
export type SendCodeResult = 'sent' | 'rate_limited' | 'offline';

/** Flow 1 · 2 states. */
export type VerifyCodeResult = 'ok' | 'invalid' | 'expired' | 'locked' | 'offline';

/** Email OTP sign-in (Supabase Auth; an in-memory one for tests and the demo backend). */
export interface EmailAuth {
  /** The signed-in user, live; null when signed out. */
  user(): Query<AuthUser | null>;
  sendCode(email: string): Promise<SendCodeResult>;
  verifyCode(email: string, code: string): Promise<VerifyCodeResult>;
  signOut(): Promise<void>;
}

/** Online / offline, live (the sync chip, sign-in banners). */
export interface Connectivity {
  online(): Query<boolean>;
}

/** Copy text for the user (Flow 9 H · Copy details). */
export interface Clipboard {
  copy(text: string): Promise<void>;
}
