import { type Money, money } from '../money';
import { type LocalDate, addDays, daysBetween } from '../time';

/** Who chose an entry's category (AI harness: stored with every transaction). */
export type CategorySource = 'user' | 'rule' | 'model';

export type Categorization = {
  readonly source: CategorySource;
  /** 0–1; null when the user chose. */
  readonly confidence: number | null;
  /** Which rules or model suggested it, for audits; null when the user chose. */
  readonly modelVersion: string | null;
};

export const USER_CHOICE: Categorization = { source: 'user', confidence: null, modelVersion: null };

/**
 * What gets stored: the suggestion's source and confidence when the user kept it; a user choice
 * otherwise (and then the suggestion goes to the correction log).
 */
export function categorizationOf(
  suggestion: Suggestion | null | undefined,
  categoryId: string,
): Categorization {
  return suggestion && suggestion.categoryId === categoryId
    ? {
        source: suggestion.source,
        confidence: suggestion.confidence,
        modelVersion: suggestion.modelVersion,
      }
    : USER_CHOICE;
}

/** What a categorizer sees: the draft being typed. */
export type CategorizationInput = {
  readonly kind: 'expense' | 'income';
  readonly description: string;
  readonly amount: Money | null;
  readonly accountId: string | null;
};

export type Suggestion = {
  readonly categoryId: string;
  readonly confidence: number;
  readonly source: Exclude<CategorySource, 'user'>;
  readonly modelVersion: string;
};

/** A past entry with the category the user kept: the rules' memory and the training labels. */
export type LabeledEntry = {
  readonly kind: 'expense' | 'income';
  readonly description: string;
  readonly amount: Money;
  readonly accountId: string;
  readonly categoryId: string;
  readonly occurredOn: LocalDate;
};

/** v1 rules: bump when they change, so stored suggestions can be audited. */
export const RULES_VERSION = 'rules-1';

/** "OXXO #1234 Reforma" and "oxxo reforma" are the same payee. */
export function normalizeDescription(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1)
    .join(' ');
}

const MAX_SUGGESTIONS = 3;
/** A first-word match (same payee, different branch) is a weaker hint. */
const PREFIX_WEIGHT = 0.6;

/**
 * AI harness v1 · rule categorizer: the same description → the categories it got before, most
 * recent first weighted by how often; then entries starting with the same word. Confidence =
 * that category's share of the matches (× 0.6 for a first-word match). Top 3, best first.
 */
export function suggestFromHistory(
  history: readonly LabeledEntry[],
  input: CategorizationInput,
): Suggestion[] {
  const text = normalizeDescription(input.description);
  if (!text) return [];
  const sameKind = history.filter((entry) => entry.kind === input.kind);
  const exact = sameKind.filter((entry) => normalizeDescription(entry.description) === text);
  const first = text.split(' ')[0]!;
  const prefix =
    exact.length > 0
      ? []
      : sameKind.filter((entry) => normalizeDescription(entry.description).split(' ')[0] === first);
  const matches = exact.length > 0 ? exact : prefix;
  if (matches.length === 0) return [];
  const weight = exact.length > 0 ? 1 : PREFIX_WEIGHT;

  const tally = new Map<string, { count: number; latest: LocalDate }>();
  for (const entry of matches) {
    const current = tally.get(entry.categoryId);
    tally.set(entry.categoryId, {
      count: (current?.count ?? 0) + 1,
      latest: current && current.latest > entry.occurredOn ? current.latest : entry.occurredOn,
    });
  }
  return [...tally.entries()]
    .sort(([, a], [, b]) => b.count - a.count || b.latest.localeCompare(a.latest))
    .slice(0, MAX_SUGGESTIONS)
    .map(([categoryId, { count }]) => ({
      categoryId,
      confidence: Math.round((count / matches.length) * weight * 100) / 100,
      source: 'rule' as const,
      modelVersion: RULES_VERSION,
    }));
}

/** A charge that repeats about monthly (AI harness v1 · PatternDetector). */
export type RecurringPattern = {
  readonly description: string;
  readonly categoryId: string;
  readonly accountId: string;
  /** The typical amount (the median). */
  readonly amount: Money;
  readonly occurrences: number;
  readonly lastOn: LocalDate;
  /** The day the next one is expected. */
  readonly nextOn: LocalDate;
};

const MIN_OCCURRENCES = 3;
const AMOUNT_TOLERANCE = 0.05;
const MONTH_MIN_DAYS = 26;
const MONTH_MAX_DAYS = 35;

/**
 * v1 recurring-charge detection: the same payee, 3+ times, each amount within ±5 % of the median,
 * about a month apart (26–35 days). Expenses only; entries already in a series are left out by
 * the caller.
 */
export function detectRecurring(entries: readonly LabeledEntry[]): RecurringPattern[] {
  const groups = new Map<string, LabeledEntry[]>();
  for (const entry of entries) {
    if (entry.kind !== 'expense') continue;
    const payee = normalizeDescription(entry.description);
    if (!payee) continue;
    const key = `${payee}|${entry.amount.currency}`;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const patterns: RecurringPattern[] = [];
  for (const group of groups.values()) {
    if (group.length < MIN_OCCURRENCES) continue;
    const sorted = [...group].sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
    const amounts = sorted.map((e) => Math.abs(e.amount.amountMinor)).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)]!;
    const steady = amounts.every((a) => Math.abs(a - median) <= median * AMOUNT_TOLERANCE);
    const gaps = sorted.slice(1).map((e, i) => daysBetween(sorted[i]!.occurredOn, e.occurredOn));
    const monthly = gaps.every((gap) => gap >= MONTH_MIN_DAYS && gap <= MONTH_MAX_DAYS);
    if (!steady || !monthly) continue;
    const last = sorted[sorted.length - 1]!;
    const averageGap = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
    patterns.push({
      description: last.description,
      categoryId: last.categoryId,
      accountId: last.accountId,
      amount: money(-median, last.amount.currency),
      occurrences: sorted.length,
      lastOn: last.occurredOn,
      nextOn: addDays(last.occurredOn, averageGap),
    });
  }
  return patterns.sort((a, b) => a.nextOn.localeCompare(b.nextOn));
}

/** AI harness · eval: how often the first suggestion (and any of the top 3) was the kept category. */
export function evaluateSuggestions(
  golden: readonly LabeledEntry[],
  suggest: (input: CategorizationInput, before: readonly LabeledEntry[]) => readonly Suggestion[],
): { total: number; accuracy: number; top3: number; covered: number } {
  let first = 0;
  let top3 = 0;
  let covered = 0;
  golden.forEach((entry, index) => {
    const suggestions = suggest(
      {
        kind: entry.kind,
        description: entry.description,
        amount: entry.amount,
        accountId: entry.accountId,
      },
      golden.slice(0, index),
    );
    if (suggestions.length > 0) covered += 1;
    if (suggestions[0]?.categoryId === entry.categoryId) first += 1;
    if (suggestions.slice(0, 3).some((s) => s.categoryId === entry.categoryId)) top3 += 1;
  });
  const total = golden.length;
  const share = (n: number) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 1000);
  return { total, accuracy: share(first), top3: share(top3), covered: share(covered) };
}
