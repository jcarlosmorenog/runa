import { useEffect, useState } from 'react';

import { useServices } from '@/di';
import type { Suggestion } from '@/domain/ai';
import { useObservable } from '@/shared/use-observable';

import { useLedgerStore } from '../state/ledger-store';
import { useQuickAddAccounts } from './use-quick-add-accounts';

/** Typing pauses this long before asking for a suggestion. */
const DEBOUNCE_MS = 300;
const MIN_LENGTH = 3;

/**
 * AI harness in quick add: once a description is typed and no category is chosen, the best
 * suggestion shows as a chip (source + confidence). Tapping it fills Category; nothing is saved
 * until Add. What was shown is remembered so a different choice becomes a training label.
 */
export function useCategorySuggestion() {
  const services = useServices();
  const draft = useLedgerStore();
  const { account } = useQuickAddAccounts();
  const [suggestions, setSuggestions] = useState<readonly Suggestion[]>([]);
  const kind = draft.kind === 'transfer' ? null : draft.kind;
  const text = draft.description.trim();
  const accountId = account?.id ?? null;

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      const ask =
        kind && text.length >= MIN_LENGTH
          ? services.suggestCategory({ kind, description: text, amount: null, accountId })
          : Promise.resolve([]);
      void ask.then((found) => current && setSuggestions(found));
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [services, kind, text, accountId]);

  const categories = useObservable(services.ledger.categories(kind ?? 'expense')) ?? [];
  const top = suggestions[0] ?? null;
  const category = top ? categories.find((c) => c.id === top.categoryId) : undefined;
  const visible = !!kind && !!category && !draft.category && text.length >= MIN_LENGTH;

  // A new description forgets the old suggestion; a visible one is remembered for Add.
  useEffect(() => {
    useLedgerStore.getState().setSuggestion(null);
  }, [kind, text]);
  useEffect(() => {
    if (visible && top) useLedgerStore.getState().setSuggestion(top);
  }, [visible, top]);

  return {
    visible,
    suggestion: top,
    category,
    apply: () => category && draft.setCategory(category),
  };
}
