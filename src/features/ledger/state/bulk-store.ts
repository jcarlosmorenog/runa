import { create } from 'zustand';

import { type Draft, EMPTY_DRAFT, draftActions } from './draft';

/**
 * Flow 7 F, Select → Set category: the category sheet (`?draft=bulk`) writes the chosen category
 * here and the Uncategorized list applies it to the selected entries.
 */
export const useBulkDraft = create<Draft>()((set) => ({ ...EMPTY_DRAFT, ...draftActions(set) }));
