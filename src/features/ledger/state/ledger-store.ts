import { create } from 'zustand';

import type { Category } from '@/domain/categories';
import type { LocalDate } from '@/domain/time';

export type EntryKind = 'expense' | 'income';
export type ChosenCategory = Pick<Category, 'id' | 'name' | 'icon' | 'color'>;

type LedgerState = {
  /** The day in the date navigator; null follows today (also across midnight). */
  selectedDay: LocalDate | null;
  /** Quick add draft. Only UI state: nothing here is saved until Add. */
  kind: EntryKind;
  amountText: string;
  /** null = the default account (last used, else the first one). */
  accountId: string | null;
  category: ChosenCategory | null;
  description: string;

  selectDay(day: LocalDate | null): void;
  setKind(kind: EntryKind): void;
  setAmountText(text: string): void;
  setAccountId(id: string): void;
  setCategory(category: ChosenCategory): void;
  setDescription(text: string): void;
  /** After Add: clear amount, category and description; keep type and account (Flow 2 B). */
  resetAfterAdd(accountId: string): void;
};

export const useLedgerStore = create<LedgerState>()((set) => ({
  selectedDay: null,
  kind: 'expense',
  amountText: '',
  accountId: null,
  category: null,
  description: '',

  selectDay: (selectedDay) => set({ selectedDay }),
  // A category belongs to one type, so switching Expense ↔ Income clears it.
  setKind: (kind) => set((s) => (s.kind === kind ? s : { kind, category: null })),
  setAmountText: (amountText) => set({ amountText }),
  setAccountId: (accountId) => set({ accountId }),
  setCategory: (category) => set({ category }),
  setDescription: (description) => set({ description }),
  resetAfterAdd: (accountId) => set({ amountText: '', category: null, description: '', accountId }),
}));
