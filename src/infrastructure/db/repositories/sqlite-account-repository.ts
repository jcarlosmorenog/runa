import { and, asc, eq, inArray, isNull } from 'drizzle-orm';

import type { Account, AssetTerms, CreditCardTerms, LoanTerms } from '@/domain/accounts';
import { type CurrencyCode, currency, money } from '@/domain/money';
import type { AccountReader, AccountWriter, Clock } from '@/domain/ports';
import { localDate } from '@/domain/time';

import type { ChangeFeed } from '../change-feed';
import { recordChange } from '../change-log';
import type { RunaDatabase } from '../database';
import { accounts, assetTerms, creditCardTerms, investmentTerms, loanTerms } from '../schema';

type AccountRow = typeof accounts.$inferSelect;
type TermsRow = typeof creditCardTerms.$inferSelect;
type LoanRow = typeof loanTerms.$inferSelect;
type AssetRow = typeof assetTerms.$inferSelect;
type InvestmentRow = typeof investmentTerms.$inferSelect;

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

function toLoanTerms(row: LoanRow, code: CurrencyCode): LoanTerms {
  return {
    annualRate: row.annualRate,
    vatRate: row.interestVatRate,
    totalPayments: row.termMonths,
    paymentsBefore: row.paymentsBefore,
    payment: money(row.paymentMinor, code),
    payFromAccountId: row.payFromAccountId,
  };
}

function toAssetTerms(row: AssetRow, code: CurrencyCode): AssetTerms {
  return {
    kind: row.assetKind,
    purchasePrice: row.purchasePriceMinor === null ? null : money(row.purchasePriceMinor, code),
    acquiredOn: row.acquiredOn ? localDate(row.acquiredOn) : null,
    linkedLoanId: row.linkedLoanId,
    lending:
      row.assetKind === 'lending'
        ? {
            borrower: row.borrower ?? '',
            annualRate: row.lendingRate,
            expectedRepaymentOn: row.expectedRepaymentOn
              ? localDate(row.expectedRepaymentOn)
              : null,
          }
        : null,
  };
}

function toAccount(
  row: AccountRow,
  terms: TermsRow | undefined,
  loan: LoanRow | undefined,
  asset: AssetRow | undefined,
  investment: InvestmentRow | undefined,
): Account {
  const code = currency(row.currency);
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: code,
    institution: row.institution,
    cardTerms: terms ? toTerms(terms, code) : null,
    loanTerms: loan ? toLoanTerms(loan, code) : null,
    assetTerms: asset ? toAssetTerms(asset, code) : null,
    investmentTerms: investment ? { trackBy: investment.trackBy } : null,
    icon: row.icon,
    color: row.color,
    archived: row.archived,
    sortOrder: row.sortOrder,
  };
}

/** Account rows → accounts with their card, loan and asset terms (one extra query per kind). */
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
  const loanIds = rows.filter((row) => row.type === 'loan').map((row) => row.id);
  const loans = new Map(
    loanIds.length === 0
      ? []
      : db
          .select()
          .from(loanTerms)
          .where(inArray(loanTerms.accountId, loanIds))
          .all()
          .map((row) => [row.accountId, row]),
  );
  const assetIds = rows.filter((row) => row.type === 'asset').map((row) => row.id);
  const assets = new Map(
    assetIds.length === 0
      ? []
      : db
          .select()
          .from(assetTerms)
          .where(inArray(assetTerms.accountId, assetIds))
          .all()
          .map((row) => [row.accountId, row]),
  );
  const investmentIds = rows.filter((row) => row.type === 'investment').map((row) => row.id);
  const investments = new Map(
    investmentIds.length === 0
      ? []
      : db
          .select()
          .from(investmentTerms)
          .where(inArray(investmentTerms.accountId, investmentIds))
          .all()
          .map((row) => [row.accountId, row]),
  );
  return rows.map((row) =>
    toAccount(
      row,
      terms.get(row.id),
      loans.get(row.id),
      assets.get(row.id),
      investments.get(row.id),
    ),
  );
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

  async saveAccount({
    id,
    cardTerms,
    loanTerms: loan,
    assetTerms: asset,
    investmentTerms: investment,
    ...fields
  }: Account): Promise<void> {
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
      tx.delete(loanTerms).where(eq(loanTerms.accountId, id)).run();
      if (loan) {
        tx.insert(loanTerms)
          .values({
            accountId: id,
            annualRate: loan.annualRate,
            interestVatRate: loan.vatRate,
            paymentMinor: loan.payment.amountMinor,
            termMonths: loan.totalPayments,
            paymentsBefore: loan.paymentsBefore,
            payFromAccountId: loan.payFromAccountId,
          })
          .run();
      }
      tx.delete(assetTerms).where(eq(assetTerms.accountId, id)).run();
      if (asset) {
        tx.insert(assetTerms)
          .values({
            accountId: id,
            assetKind: asset.kind,
            purchasePriceMinor: asset.purchasePrice?.amountMinor ?? null,
            acquiredOn: asset.acquiredOn,
            linkedLoanId: asset.linkedLoanId,
            borrower: asset.lending?.borrower ?? null,
            lendingRate: asset.lending?.annualRate ?? null,
            expectedRepaymentOn: asset.lending?.expectedRepaymentOn ?? null,
          })
          .run();
      }
      tx.delete(investmentTerms).where(eq(investmentTerms.accountId, id)).run();
      if (investment) {
        tx.insert(investmentTerms).values({ accountId: id, trackBy: investment.trackBy }).run();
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
