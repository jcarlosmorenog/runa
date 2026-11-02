import type { Repeat } from '@/application/schedules';
import type { Category } from '@/domain/categories';

export type EntryKind = 'expense' | 'income' | 'transfer';
export type ChosenCategory = Pick<Category, 'id' | 'name' | 'icon' | 'color'>;

/** One entry being written: shared by quick add and the Edit sheet, so the pickers serve both. */
export type DraftFields = {
  kind: EntryKind;
  /** The amount; on an exchange, "You send". */
  amountText: string;
  /** Expense/income account, or a transfer's From. null = quick add's default account. */
  accountId: string | null;
  category: ChosenCategory | null;
  description: string;
  /** Transfers (Flow 3). null To = quick add's default (where From last sent to). */
  toAccountId: string | null;
  feeOpen: boolean;
  feeText: string;
  /** Exchange "You receive"; empty shows the Banxico estimate. */
  receivedText: string;
  /** Movement label; null = automatic for the shape. */
  label: ChosenCategory | null;
  /** MSI months on a card expense (S3); null = paid at once. */
  installments: number | null;
  /** Flow 4 D: repeat this entry; null = once. Not with installments. */
  repeat: Repeat | null;
};

export type DraftActions = {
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
  setInstallments(months: number | null): void;
  setRepeat(repeat: Repeat | null): void;
};

export type Draft = DraftFields & DraftActions;

export const EMPTY_DRAFT: DraftFields = {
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
  installments: null,
  repeat: null,
};

type Set = (partial: Partial<DraftFields> | ((s: DraftFields) => Partial<DraftFields>)) => void;

/** The draft's setters, for any zustand store that holds DraftFields. */
export function draftActions(set: Set): DraftActions {
  return {
    // A category belongs to one type, so switching tabs clears it.
    setKind: (kind) =>
      set((s) => (s.kind === kind ? {} : { kind, category: null, installments: null })),
    setAmountText: (amountText) => set({ amountText }),
    // A new account can change the currency or the shape: typed amounts no longer apply.
    setAccountId: (accountId) =>
      set({ accountId, receivedText: '', label: null, installments: null }),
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
    setInstallments: (installments) => set({ installments }),
    setRepeat: (repeat) => set({ repeat }),
  };
}
