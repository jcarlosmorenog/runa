import { create } from 'zustand';

import { type Draft, EMPTY_DRAFT, draftActions } from './draft';

/** Flow 3 B sheet (Pay BBVA Oro): its From picker (`?draft=pay`) writes here; To is the card. */
export const usePayDraft = create<Draft>()((set) => ({ ...EMPTY_DRAFT, ...draftActions(set) }));
