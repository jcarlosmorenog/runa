import { type CategorizationInput, type Suggestion, suggestFromHistory } from '@/domain/ai';
import type { LabeledHistory, TransactionCategorizer } from '@/domain/ports';

/** AI harness v1: suggests from your own history (domain rules); swapped for a model in v2. */
export class RuleCategorizer implements TransactionCategorizer {
  constructor(private readonly history: LabeledHistory) {}

  async suggest(input: CategorizationInput): Promise<Suggestion[]> {
    return suggestFromHistory(await this.history.labeledEntries(), input);
  }
}
