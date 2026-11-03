import { type LabeledEntry, evaluateSuggestions, suggestFromHistory } from '@/domain/ai';
import type { CorrectionLog, LabeledHistory } from '@/domain/ports';

export type GoldenSetDeps = { history: LabeledHistory; corrections: CorrectionLog };

/**
 * AI harness · eval: the labeled history (the category the user kept on every posted expense and
 * income), oldest first. Corrected entries already carry the final category, so the correction
 * log only adds how often suggestions were wrong.
 */
export async function exportGoldenSet(deps: GoldenSetDeps): Promise<{
  entries: LabeledEntry[];
  corrections: number;
}> {
  const entries = (await deps.history.labeledEntries()).map(({ inSeries: _, ...entry }) => entry);
  return { entries, corrections: (await deps.corrections.corrections()).length };
}

/** Replays the golden set through the v1 rules: accuracy and top-3 before any model ships. */
export async function evaluateRules(deps: GoldenSetDeps) {
  const { entries } = await exportGoldenSet(deps);
  return evaluateSuggestions(entries, (input, before) => suggestFromHistory(before, input));
}
