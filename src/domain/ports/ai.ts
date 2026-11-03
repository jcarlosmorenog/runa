import type {
  CategorizationInput,
  LabeledEntry,
  RecurringPattern,
  Suggestion,
} from '../ai/categorize';
import type { Money } from '../money';

/** AI harness · suggests categories for a draft (v1 rules; v2 an on-device model). */
export interface TransactionCategorizer {
  suggest(input: CategorizationInput): Promise<Suggestion[]>;
}

/** AI harness · finds repeating charges (v1 rules; v2 trends and anomalies too). */
export interface PatternDetector {
  recurring(): Promise<RecurringPattern[]>;
}

/** v2: ideas for idle money (Foundation Models + tools). v1 ships a stub with nothing to say. */
export type Advice = {
  readonly kind: 'pay_card' | 'pay_loan' | 'invest' | 'set_aside';
  readonly amount: Money;
};
export interface Advisor {
  advise(): Promise<Advice[]>;
}

/** A suggested category the user changed: what was typed, what was suggested, what was kept. */
export type CategoryCorrection = {
  readonly transactionId: string;
  readonly input: Required<Pick<CategorizationInput, 'kind' | 'description'>> & {
    readonly amount: Money;
    readonly accountId: string;
  };
  readonly suggestion: Suggestion;
  readonly finalCategoryId: string;
  readonly at: number;
};

/** AI harness · correction log (training labels). */
export interface CorrectionLog {
  recordCorrection(correction: CategoryCorrection): Promise<void>;
  corrections(): Promise<CategoryCorrection[]>;
}

/** Posted expenses and income with the category kept, oldest first (rules' memory, eval set). */
export interface LabeledHistory {
  labeledEntries(): Promise<(LabeledEntry & { readonly inSeries: boolean })[]>;
}
