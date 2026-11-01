import { create } from 'zustand';

import type { SetupProgress } from '@/domain/setup';

type SetupState = {
  /** null until loaded from the device (or started fresh). */
  progress: SetupProgress | null;
  load(progress: SetupProgress): void;
  update(patch: Partial<SetupProgress>): void;
};

/** Flow 1 setup shared by the paged screen and the account sheet. Saved by useSetup on change. */
export const useSetupStore = create<SetupState>()((set) => ({
  progress: null,
  load: (progress) => set({ progress }),
  update: (patch) =>
    set((state) => (state.progress ? { progress: { ...state.progress, ...patch } } : state)),
}));
