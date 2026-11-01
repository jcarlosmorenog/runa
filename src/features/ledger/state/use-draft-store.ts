import { useLocalSearchParams } from 'expo-router';

import type { Draft } from './draft';
import { useBulkDraft } from './bulk-store';
import { useEditStore } from './edit-store';
import { useLedgerStore } from './ledger-store';
import { usePayDraft } from './pay-store';

type DraftHook = <T>(selector: (state: Draft) => T) => T;

const STORES = { edit: useEditStore, bulk: useBulkDraft, pay: usePayDraft, quick: useLedgerStore };

/**
 * Which form a picker sheet writes to: quick add (default), the Edit sheet (`?draft=edit`), the
 * Uncategorized list's Set category (`?draft=bulk`) or the Pay card sheet (`?draft=pay`).
 */
export function useDraftStore(): { useDraft: DraftHook; isEdit: boolean } {
  const { draft } = useLocalSearchParams<{ draft?: 'edit' | 'bulk' | 'pay' }>();
  return {
    useDraft: STORES[draft ?? 'quick'] as DraftHook,
    // Explicit ids, no quick-add defaults.
    isEdit: draft === 'edit' || draft === 'bulk' || draft === 'pay',
  };
}
