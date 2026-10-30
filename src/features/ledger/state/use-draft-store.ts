import { useLocalSearchParams } from 'expo-router';

import type { Draft } from './draft';
import { useEditStore } from './edit-store';
import { useLedgerStore } from './ledger-store';

type DraftHook = <T>(selector: (state: Draft) => T) => T;

/** Which form a picker sheet writes to: quick add (default) or the Edit sheet (`?draft=edit`). */
export function useDraftStore(): { useDraft: DraftHook; isEdit: boolean } {
  const { draft } = useLocalSearchParams<{ draft?: 'edit' }>();
  const isEdit = draft === 'edit';
  return { useDraft: (isEdit ? useEditStore : useLedgerStore) as DraftHook, isEdit };
}
