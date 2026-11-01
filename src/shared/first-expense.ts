import { create } from 'zustand';

type FirstExpenseState = {
  /** All set → "Add your first expense": the Ledger focuses quick add's amount once. */
  pending: boolean;
  request(): void;
  consume(): void;
};

/** Hand-off from setup (Flow 1 All set) to the Ledger's quick add (Flow 2 B). */
export const useFirstExpense = create<FirstExpenseState>()((set) => ({
  pending: false,
  request: () => set({ pending: true }),
  consume: () => set({ pending: false }),
}));
