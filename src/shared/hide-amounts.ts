import { create } from 'zustand';

import type { Money } from '@/domain/money';

import { type AmountSign, formatAmount, formatWholeAmount } from './format';

/** What a hidden amount shows; the currency code stays beside it. */
export const HIDDEN_AMOUNT = '•••••';

type HideAmountsState = {
  /** Flow 9 E: every amount shows ••••• until Face ID. Forms still show what you type. */
  readonly hidden: boolean;
  /** Shown again with Face ID until the app goes to the background. */
  readonly revealed: boolean;
  setHidden(hidden: boolean): void;
  setRevealed(revealed: boolean): void;
  /** Registered by Settings at launch: Face ID → reveal; long-press ᚠ → hide / show. */
  readonly actions: { reveal?: () => void; quickToggle?: () => void };
  setActions(actions: HideAmountsState['actions']): void;
};

export const useHideAmounts = create<HideAmountsState>()((set) => ({
  hidden: false,
  revealed: false,
  setHidden: (hidden) => set({ hidden, revealed: false }),
  setRevealed: (revealed) => set({ revealed }),
  actions: {},
  setActions: (actions) => set({ actions }),
}));

/** True while amounts are hidden and not revealed. */
export const useAmountsMasked = () => useHideAmounts((s) => s.hidden && !s.revealed);

/** formatAmount / formatWholeAmount that show ••••• while amounts are hidden (display screens). */
export function useMaskedAmounts() {
  const masked = useAmountsMasked();
  return {
    masked,
    formatAmount: (value: Money, sign?: AmountSign) =>
      masked ? HIDDEN_AMOUNT : formatAmount(value, sign),
    formatWholeAmount: (value: Money) => (masked ? HIDDEN_AMOUNT : formatWholeAmount(value)),
  };
}
