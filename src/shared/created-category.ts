import { create } from 'zustand';

import type { Category } from '@/domain/categories';

type CreatedCategoryState = {
  /** A category just created from a picker's "+ New category", waiting to be selected. */
  created: Category | null;
  publish(category: Category): void;
  consume(): void;
};

/**
 * Hand-off between features: the Categories form publishes, the picker that opened it (quick add,
 * Edit sheet, label sheet) selects it and closes (Flow 7 B, from a picker).
 */
export const useCreatedCategory = create<CreatedCategoryState>()((set) => ({
  created: null,
  publish: (created) => set({ created }),
  consume: () => set({ created: null }),
}));
