import { type RecurringPattern, detectRecurring } from '@/domain/ai';
import type { LabeledHistory, PatternDetector } from '@/domain/ports';

/** AI harness v1: monthly charges you pay by hand (entries already in a series are left out). */
export class RulePatternDetector implements PatternDetector {
  constructor(private readonly history: LabeledHistory) {}

  async recurring(): Promise<RecurringPattern[]> {
    const entries = await this.history.labeledEntries();
    return detectRecurring(entries.filter((entry) => !entry.inSeries));
  }
}
