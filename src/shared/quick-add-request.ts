import { create } from 'zustand';

/** What another screen asks quick add to open with (Flow 1 All set, Flow 5 C actions). */
export type QuickAddRequest = {
  kind: 'expense' | 'income' | 'transfer';
  /** Preselects the account (a transfer's From). */
  accountId?: string;
};

type QuickAddRequestState = {
  request: QuickAddRequest | null;
  /** Counts requests; quick add remounts its amount with this key to focus it. */
  seq: number;
  ask(request: QuickAddRequest): void;
  consume(): void;
};

/** Hand-off to the Ledger's quick add: it applies the request, focuses the amount, and clears it. */
export const useQuickAddRequest = create<QuickAddRequestState>()((set) => ({
  request: null,
  seq: 0,
  ask: (request) => set((s) => ({ request, seq: s.seq + 1 })),
  consume: () => set({ request: null }),
}));
