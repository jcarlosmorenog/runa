import { create } from 'zustand';

import type { Category } from '@/domain/categories';
import type { LocalDate } from '@/domain/time';

export type EntryKind = 'expense' | 'income' | 'transfer';
export type ChosenCategory = Pick<Category, 'id' | 'name' | 'icon' | 'color'>;

type LedgerState = {
  /** The day in the date navigator; null follows today (also across midnight). */
  selectedDay: LocalDate | null;
  /** Quick add draft. Only UI state: nothing here is saved until Add. */
  kind: EntryKind;
  /** The amount; on an exchange, "You send". */
  amountText: string;
  /** Expense/income account, or a transfer's From. null = the default (last used, else first). */
  accountId: string | null;
  category: ChosenCategory | null;
  description: string;
  /** Transfer tab (Flow 3). null To = the last account this From sent to. */
  toAccountId: string | null;
  feeOpen: boolean;
  feeText: string;
  /** Exchange "You receive"; empty shows the Banxico estimate. */
  receivedText: string;
  /** Movement label; null = automatic for the shape. */
  label: ChosenCategory | null;

  selectDay(day: LocalDate | null): void;
  setKind(kind: EntryKind): void;
  setAmountText(text: string): void;
  setAccountId(id: string): void;
  setCategory(category: ChosenCategory): void;
  setDescription(text: string): void;
  setToAccountId(id: string): void;
  /** Swaps From and To; on an exchange the two amounts swap too (Flow 3 C). */
  swap(from: string, to: string): void;
  setFeeOpen(open: boolean): void;
  setFeeText(text: string): void;
  setReceivedText(text: string): void;
  setLabel(label: ChosenCategory): void;
  /** After Add: clear the amounts and choices; keep type and accounts (Flow 2 B). */
  resetAfterAdd(accountId: string): void;
};

export const useLedgerStore = create<LedgerState>()((set) => ({
  selectedDay: null,
  kind: 'expense',
  amountText: '',
  accountId: null,
  category: null,
  description: '',
  toAccountId: null,
  feeOpen: false,
  feeText: '',
  receivedText: '',
  label: null,

  selectDay: (selectedDay) => set({ selectedDay }),
  // A category belongs to one type, so switching tabs clears it.
  setKind: (kind) => set((s) => (s.kind === kind ? s : { kind, category: null })),
  setAmountText: (amountText) => set({ amountText }),
  // A new account can change the currency or the shape: typed amounts no longer apply.
  setAccountId: (accountId) => set({ accountId, receivedText: '', label: null }),
  setCategory: (category) => set({ category }),
  setDescription: (description) => set({ description }),
  setToAccountId: (toAccountId) => set({ toAccountId, receivedText: '', label: null }),
  swap: (from, to) =>
    set((s) => ({
      accountId: to,
      toAccountId: from,
      amountText: s.receivedText || s.amountText,
      receivedText: s.receivedText ? s.amountText : '',
      label: null,
    })),
  setFeeOpen: (feeOpen) => set(feeOpen ? { feeOpen } : { feeOpen, feeText: '' }),
  setFeeText: (feeText) => set({ feeText }),
  setReceivedText: (receivedText) => set({ receivedText }),
  setLabel: (label) => set({ label }),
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
    }),
}));
