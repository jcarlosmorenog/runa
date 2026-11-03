import { create } from 'zustand';

import type { Suggestion } from '@/domain/ai';
import type { LocalDate } from '@/domain/time';

import { type Draft, EMPTY_DRAFT, draftActions } from './draft';

export type { ChosenCategory, EntryKind } from './draft';

type LedgerState = Draft & {
  /** The day in the date navigator; null follows today (also across midnight). */
  selectedDay: LocalDate | null;
  selectDay(day: LocalDate | null): void;
  /** After Add: clear the amounts and choices; keep type and accounts (Flow 2 B). */
  resetAfterAdd(accountId: string): void;
  /** The category suggestion on screen (AI harness): saved with the entry, or logged if changed. */
  suggestion: Suggestion | null;
  setSuggestion(suggestion: Suggestion | null): void;
};

/** The Ledger's UI state: selected day + the quick add draft. Nothing here is saved until Add. */
export const useLedgerStore = create<LedgerState>()((set) => ({
  ...EMPTY_DRAFT,
  ...draftActions(set),
  selectedDay: null,
  selectDay: (selectedDay) => set({ selectedDay }),
  suggestion: null,
  setSuggestion: (suggestion) => set({ suggestion }),
  resetAfterAdd: (accountId) =>
    set({
      amountText: '',
      category: null,
      description: '',
      accountId,
      feeOpen: false,
      feeText: '',
      receivedText: '',
      label: null,
      installments: null,
      repeat: null,
      suggestion: null,
    }),
}));
