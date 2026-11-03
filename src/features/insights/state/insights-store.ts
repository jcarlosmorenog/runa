import { create } from 'zustand';

import type { CurrencyCode } from '@/domain/money';
import type { LocalDate } from '@/domain/time';

type InsightsState = {
  /** The month shown (its 1st); null follows the current month. */
  month: LocalDate | null;
  setMonth(month: LocalDate | null): void;
  /** Original mode's currency chip (This month, By category); null = the first one. */
  currency: CurrencyCode | null;
  setCurrency(currency: CurrencyCode): void;
};

/** Insights UI state shared by the tab and its month sheet. Nothing here is saved. */
export const useInsightsStore = create<InsightsState>()((set) => ({
  month: null,
  setMonth: (month) => set({ month }),
  currency: null,
  setCurrency: (currency) => set({ currency }),
}));
