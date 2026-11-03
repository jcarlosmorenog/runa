import type { CategorizationInput, Suggestion } from '@/domain/ai';
import type {
  CategoryReader,
  SettingsReader,
  SettingsWriter,
  TransactionCategorizer,
} from '@/domain/ports';

export type SuggestDeps = {
  categorizer: TransactionCategorizer;
  categories: CategoryReader;
  settings: SettingsReader;
};

/**
 * Quick add's category hint (AI harness guardrails: it only suggests, shows its source and
 * confidence, and is off when the user turned AI off). Hidden or deleted categories never come up.
 */
export async function suggestCategory(
  deps: SuggestDeps,
  input: CategorizationInput,
): Promise<Suggestion[]> {
  if ((await deps.settings.getSetting('aiSuggestions')) === false) return [];
  const usable = new Set(
    (await deps.categories.listCategories({ type: input.kind })).map((c) => c.id),
  );
  return (await deps.categorizer.suggest(input)).filter((s) => usable.has(s.categoryId));
}

/** Settings · Category suggestions. */
export async function setAiSuggestions(
  deps: { settings: SettingsWriter },
  on: boolean,
): Promise<void> {
  await deps.settings.saveSetting('aiSuggestions', on);
}
