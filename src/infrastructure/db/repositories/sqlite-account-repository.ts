import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

import type { Account, CreditCardTerms } from '@/domain/accounts';
import { type CurrencyCode, currency, money } from '@/domain/money';
import type { AccountReader, AccountWriter, Clock } from '@/domain/ports';
import { localDate } from '@/domain/time';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { accounts, creditCardTerms } from '../schema';

type AccountRow = typeof accounts.$inferSelect;
type TermsRow = typeof creditCardTerms.$inferSelect;

function toTerms(row: TermsRow, code: CurrencyCode): CreditCardTerms {
  const amount = (minor: number | null) => (minor === null ? null : money(minor, code));
  return {
    creditLimit: amount(row.creditLimitMinor),
    statementDay: row.statementDay,
    dueDay: row.dueDay,
    last4: row.last4,
    statementOverride: amount(row.statementOverrideMinor),
    statementOverrideFor: row.statementOverrideFor ? localDate(row.statementOverrideFor) : null,
  };
}

function toAccount(row: AccountRow, terms: TermsRow | undefined): Account {
  const code = currency(row.currency);
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: code,
    institution: row.institution,
    cardTerms: terms ? toTerms(terms, code) : null,
    icon: row.icon,
    color: row.color,
    archived: row.archived,
    sortOrder: row.sortOrder,
  };
}

/** Account rows → accounts with their card terms (one extra query for all of them). */
export function withCardTerms(db: RunaDatabase, rows: readonly AccountRow[]): Account[] {
  const cards = rows.filter((row) => row.type === 'credit_card').map((row) => row.id);
  const terms = new Map(
    cards.length === 0
      ? []
      : db
          .select()
          .from(creditCardTerms)
          .where(inArray(creditCardTerms.accountId, cards))
          .all()
          .map((row) => [row.accountId, row]),
  );
  return rows.map((row) => toAccount(row, terms.get(row.id)));
}

export class SqliteAccountRepository implements AccountReader, AccountWriter {
  constructor(
    private readonly db: RunaDatabase,
    private readonly clock: Clock,
    private readonly changes: ChangeFeed,
  ) {}

  async getAccount(id: string): Promise<Account | null> {
    const row = this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)))
      .get();
    return row ? withCardTerms(this.db, [row])[0]! : null;
  }

  async listAccounts({ includeArchived = false } = {}): Promise<Account[]> {
    const rows = this.db
      .select()
      .from(accounts)
      .where(
        and(isNull(accounts.deletedAt), includeArchived ? undefined : eq(accounts.archived, false)),
      )
      .orderBy(asc(accounts.sortOrder), asc(accounts.name))
      .all();
    return withCardTerms(this.db, rows);
  }

  async saveAccount({ id, cardTerms, ...fields }: Account): Promise<void> {
    const now = this.clock.now();
    this.db.transaction((tx) => {
      tx.insert(accounts)
        .values({ id, ...fields, createdAt: now, updatedAt: now })
        .onConflictDoUpdate({ target: accounts.id, set: { ...fields, updatedAt: now } })
        .run();
      tx.delete(creditCardTerms).where(eq(creditCardTerms.accountId, id)).run();
      if (cardTerms) {
        tx.insert(creditCardTerms)
          .values({
            accountId: id,
            creditLimitMinor: cardTerms.creditLimit?.amountMinor ?? null,
            statementDay: cardTerms.statementDay,
            dueDay: cardTerms.dueDay,
            last4: cardTerms.last4,
            statementOverrideMinor: cardTerms.statementOverride?.amountMinor ?? null,
            statementOverrideFor: cardTerms.statementOverrideFor,
          })
          .run();
      }
      recordChange(tx, 'account', id, 'upsert', now);
    });
    this.changes.notify();
  }

  async deleteAccount(id: string): Promise<void> {
    const now = this.clock.now();
    const deleted = this.db.transaction((tx) => {
      const result = tx
        .update(accounts)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(eq(accounts.id, id), isNull(accounts.deletedAt)))
        .run();
      if (result.changes === 0) return false;
      recordChange(tx, 'account', id, 'delete', now);
      return true;
    });
    if (deleted) this.changes.notify();
  }
}
