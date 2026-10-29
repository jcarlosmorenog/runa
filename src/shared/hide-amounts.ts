import { create } from 'zustand';

type HideAmountsState = {
  /** Flow 9 E: every amount shows ••••• until Face ID. Forms still show what you type. */
  readonly hidden: boolean;
  setHidden(hidden: boolean): void;
};

// Persistence and the Face ID reveal come with Flow 9.
export const useHideAmounts = create<HideAmountsState>()((set) => ({
  hidden: false,
  setHidden: (hidden) => set({ hidden }),
}));
