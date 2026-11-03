import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

import type { LabeledEntry } from '@/domain/ai';
import type { CategoryCorrection, Clock, CorrectionLog, LabeledHistory } from '@/domain/ports';
import { currency, money } from '@/domain/money';
import { localDate } from '@/domain/time';

import type { RunaDatabase } from './database';
import { categories, categoryCorrections, postings, transactions } from './schema';

/**
 * AI harness storage: the labeled history the rules learn from (posted expenses and income with
 * the category kept) and the correction log. Both stay on this iPhone.
 */
export class SqliteAiStore implements LabeledHistory, CorrectionLog {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
  ) {}

  async labeledEntries(): Promise<(LabeledEntry & { inSeries: boolean })[]> {
    const rows = this.db
      .select({
        id: transactions.id,
        kind: transactions.kind,
        description: transactions.description,
        occurredOn: transactions.occurredOn,
        scheduleId: transactions.scheduleId,
        accountId: postings.accountId,
        categoryId: postings.categoryId,
        amountMinor: postings.amountMinor,
        currency: postings.currency,
      })
      .from(transactions)
      .innerJoin(postings, eq(postings.transactionId, transactions.id))
      .leftJoin(categories, eq(categories.id, postings.categoryId))
      .where(
        and(
          inArray(transactions.kind, ['expense', 'income']),
          inArray(transactions.status, ['cleared', 'pending']),
          isNull(transactions.deletedAt),
          isNull(categories.deletedAt),
        ),
      )
      .orderBy(asc(transactions.occurredAt), asc(transactions.seq), asc(postings.line))
      .all();
    type Draft = { -readonly [K in keyof LabeledEntry]?: LabeledEntry[K] } & { inSeries: boolean };
    const entries = new Map<string, Draft>();
    for (const row of rows) {
      const entry: Draft = entries.get(row.id) ?? {
        kind: row.kind as LabeledEntry['kind'],
        description: row.description,
        occurredOn: localDate(row.occurredOn),
        inSeries: row.scheduleId !== null,
      };
      if (row.accountId) {
        entry.accountId = row.accountId;
        entry.amount = money(row.amountMinor, currency(row.currency));
      } else if (row.categoryId) {
        entry.categoryId = row.categoryId;
      }
      entries.set(row.id, entry);
    }
    return [...entries.values()].filter(
      (e): e is LabeledEntry & { inSeries: boolean } =>
        !!e.accountId && !!e.categoryId && !!e.amount && e.description !== '',
    );
  }

  async recordCorrection(correction: CategoryCorrection): Promise<void> {
    this.db
      .insert(categoryCorrections)
      .values({
        transactionId: correction.transactionId,
        kind: correction.input.kind,
        description: correction.input.description,
        amountMinor: correction.input.amount.amountMinor,
        currency: correction.input.amount.currency,
        accountId: correction.input.accountId,
        suggestedCategoryId: correction.suggestion.categoryId,
        suggestedConfidence: correction.suggestion.confidence,
        modelVersion: correction.suggestion.modelVersion,
        finalCategoryId: correction.finalCategoryId,
        createdAt: correction.at || this.clock.now(),
      })
      .run();
  }

  async corrections(): Promise<CategoryCorrection[]> {
    return this.db
      .select()
      .from(categoryCorrections)
      .orderBy(asc(categoryCorrections.id))
      .all()
      .map((row) => ({
        transactionId: row.transactionId,
        input: {
          kind: row.kind,
          description: row.description,
          amount: money(row.amountMinor, currency(row.currency)),
          accountId: row.accountId,
        },
        suggestion: {
          categoryId: row.suggestedCategoryId,
          confidence: row.suggestedConfidence,
          source: 'rule',
          modelVersion: row.modelVersion,
        },
        finalCategoryId: row.finalCategoryId,
        at: row.createdAt,
      }));
  }
}
