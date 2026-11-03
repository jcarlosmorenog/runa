import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

// Relative imports: drizzle-kit loads this file outside Metro/Jest, without the @/ alias.
import { ACCOUNT_TYPES } from '../../domain/accounts/account';
import { BUILT_IN_CATEGORIES, CATEGORY_TYPES } from '../../domain/categories/category';
import { POSTING_ROLES, SYSTEM_ACCOUNTS } from '../../domain/ledger/posting';
import {
  TRANSACTION_KINDS,
  TRANSACTION_SOURCES,
  TRANSACTION_STATUSES,
} from '../../domain/ledger/transaction';

// Schema v1 (Notion "1 · Domain & Data Model"). Times are epoch ms; days are local YYYY-MM-DD.
// Synced tables carry updated_at (last write wins) and deleted_at (tombstone, R24).
const synced = {
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
};

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ACCOUNT_TYPES }).notNull(),
  currency: text('currency').notNull(),
  institution: text('institution'),
  icon: text('icon').notNull(),
  color: text('color').notNull(),
  archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  ...synced,
});

/** Part of the account aggregate: written with its credit-card account (schema v3). */
export const creditCardTerms = sqliteTable(
  'credit_card_terms',
  {
    accountId: text('account_id')
      .primaryKey()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    /** In the card's currency, minor units. */
    creditLimitMinor: integer('credit_limit_minor'),
    statementDay: integer('statement_day').notNull(),
    dueDay: integer('due_day').notNull(),
    last4: text('last4'),
    statementOverrideMinor: integer('statement_override_minor'),
    /** The cut date (YYYY-MM-DD) of the statement the override is for. */
    statementOverrideFor: text('statement_override_for'),
  },
  (t) => [
    check('credit_card_terms_statement_day', sql`${t.statementDay} BETWEEN 1 AND 31`),
    check('credit_card_terms_due_day', sql`${t.dueDay} BETWEEN 1 AND 31`),
  ],
);

/** Part of the account aggregate: written with its loan account (schema v7, Flow 5 B · Loan). */
export const loanTerms = sqliteTable(
  'loan_terms',
  {
    accountId: text('account_id')
      .primaryKey()
      .references(() => accounts.id, { onDelete: 'cascade' }),
    /** Decimal strings: 12.5 % = "0.125"; VAT on interest "0.16" or "0". */
    annualRate: text('annual_rate').notNull(),
    interestVatRate: text('interest_vat_rate').notNull(),
    method: text('method', { enum: ['fixed_payment'] })
      .notNull()
      .default('fixed_payment'),
    /** In the loan's currency, minor units: principal + interest + VAT each month. */
    paymentMinor: integer('payment_minor').notNull(),
    /** All payments of the loan ("36 of 60"); null when unknown. */
    termMonths: integer('term_months'),
    paymentsBefore: integer('payments_before').notNull().default(0),
    payFromAccountId: text('pay_from_account_id').references(() => accounts.id),
  },
  (t) => [check('loan_terms_payments_before', sql`${t.paymentsBefore} >= 0`)],
);

/** Part of the account aggregate: written with its asset account (schema v9, Flow 6 / Flow 5 G). */
export const assetTerms = sqliteTable('asset_terms', {
  accountId: text('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  assetKind: text('asset_kind', {
    enum: ['vehicle', 'real_estate', 'other', 'lending'],
  }).notNull(),
  /** In the asset's currency, minor units; null when unknown. */
  purchasePriceMinor: integer('purchase_price_minor'),
  acquiredOn: text('acquired_on'),
  linkedLoanId: text('linked_loan_id').references(() => accounts.id),
  /** Money lent (asset_kind lending) only: who owes it, the yearly rate, the planned repayment. */
  borrower: text('borrower'),
  lendingRate: text('lending_rate'),
  expectedRepaymentOn: text('expected_repayment_on'),
});

/** Part of the account aggregate: how an investment account is tracked (schema v10, Flow 5 B). */
export const investmentTerms = sqliteTable('investment_terms', {
  accountId: text('account_id')
    .primaryKey()
    .references(() => accounts.id, { onDelete: 'cascade' }),
  trackBy: text('track_by', { enum: ['holdings', 'total'] }).notNull(),
});

export const categories = sqliteTable(
  'categories',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    /** categoryNameKey(name): unique among non-deleted categories of all types (R9). */
    nameKey: text('name_key').notNull(),
    type: text('type', { enum: CATEGORY_TYPES }).notNull(),
    parentId: text('parent_id').references((): ReturnType<typeof text> => categories.id),
    icon: text('icon').notNull(),
    color: text('color').notNull(),
    hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    builtIn: text('built_in', { enum: BUILT_IN_CATEGORIES }),
    /** Seed key (`card_payment`…) for seeded categories; null for the user's own. */
    seedKey: text('seed_key'),
    ...synced,
  },
  (t) => [
    uniqueIndex('categories_name_key_unique')
      .on(t.nameKey)
      .where(sql`${t.deletedAt} IS NULL`),
    uniqueIndex('categories_built_in_unique')
      .on(t.builtIn)
      .where(sql`${t.builtIn} IS NOT NULL AND ${t.deletedAt} IS NULL`),
    index('categories_parent_idx').on(t.parentId),
  ],
);

export const schedules = sqliteTable('schedules', {
  id: text('id').primaryKey(),
  frequency: text('frequency', {
    enum: ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly', 'custom'],
  }).notNull(),
  /** Custom only, RFC 5545 style: `FREQ=MONTHLY;INTERVAL=2`. */
  rrule: text('rrule'),
  amountVaries: integer('amount_varies', { mode: 'boolean' }).notNull().default(false),
  loanAccountId: text('loan_account_id').references(() => accounts.id),
  /** Ends after this many occurrences (counting the first); null = no count. */
  occurrencesLeft: integer('occurrences_left'),
  /** Ends on this day; null = no end date. */
  endDate: text('end_date'),
  keepRepeating: integer('keep_repeating', { mode: 'boolean' }).notNull().default(false),
  /** JSON: the change and description each occurrence records. */
  template: text('template').notNull(),
  /** The first occurrence; monthly series keep its day. Always set (nullable only for the v6 migration). */
  startOn: text('start_on'),
  /** Index of the first occurrence not created yet; null when all exist. */
  nextIndex: integer('next_index'),
  /** That occurrence's day, or the last one's once all exist. */
  nextDate: text('next_date').notNull(),
  ...synced,
});

export const transactions = sqliteTable(
  'transactions',
  {
    id: text('id').primaryKey(),
    seq: integer('seq').notNull(),
    kind: text('kind', { enum: TRANSACTION_KINDS }).notNull(),
    occurredOn: text('occurred_on').notNull(),
    occurredAt: integer('occurred_at').notNull(),
    timeZone: text('time_zone').notNull(),
    status: text('status', { enum: TRANSACTION_STATUSES }).notNull(),
    description: text('description').notNull().default(''),
    labelCategoryId: text('label_category_id').references(() => categories.id),
    /** Exchanges only: 1 fx_base = fx_rate fx_quote (decimal string, received ÷ sent). */
    fxBase: text('fx_base'),
    fxQuote: text('fx_quote'),
    fxRate: text('fx_rate'),
    source: text('source', { enum: TRANSACTION_SOURCES }).notNull().default('manual'),
    scheduleId: text('schedule_id').references(() => schedules.id),
    /** MSI (S3): number of monthly installments and the cut date that bills the first. */
    installmentMonths: integer('installment_months'),
    installmentFirstStatement: text('installment_first_statement'),
    /** Investments (Flow 5 F): trades and price updates as JSON; holdings are folded from them. */
    investment: text('investment'),
    /** AI harness: who chose the category (user · rule · model), how sure, which rules / model. */
    categorySource: text('category_source', { enum: ['user', 'rule', 'model'] }),
    categoryConfidence: real('category_confidence'),
    categoryModelVersion: text('category_model_version'),
    ...synced,
  },
  (t) => [
    index('transactions_occurred_on_idx').on(t.occurredOn),
    index('transactions_seq_idx').on(t.seq),
  ],
);

/** Part of the transaction aggregate: replaced as a whole on save, never synced on its own. */
export const postings = sqliteTable(
  'postings',
  {
    id: text('id').primaryKey(),
    transactionId: text('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    /** Order within the transaction. */
    line: integer('line').notNull(),
    accountId: text('account_id').references(() => accounts.id),
    categoryId: text('category_id').references(() => categories.id),
    systemAccount: text('system_account', { enum: SYSTEM_ACCOUNTS }),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    /** Amount in MXN minor units for reports; null until an FX rate is known. */
    amountBaseMinor: integer('amount_base_minor'),
    role: text('role', { enum: POSTING_ROLES }),
  },
  (t) => [
    uniqueIndex('postings_transaction_line_unique').on(t.transactionId, t.line),
    index('postings_account_idx').on(t.accountId),
    index('postings_category_idx').on(t.categoryId),
    check(
      'postings_one_target',
      sql`(${t.accountId} IS NOT NULL) + (${t.categoryId} IS NOT NULL) + (${t.systemAccount} IS NOT NULL) = 1`,
    ),
    check('postings_non_zero', sql`${t.amountMinor} <> 0`),
  ],
);

/** Banxico (server) or manual rates, cached for offline use. */
export const fxRates = sqliteTable(
  'fx_rates',
  {
    date: text('date').notNull(),
    base: text('base').notNull(),
    quote: text('quote').notNull(),
    rate: text('rate').notNull(),
    source: text('source', { enum: ['banxico', 'manual'] }).notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  // A manual rate sits beside Banxico's for the same day and wins in conversions (Flow 9 C).
  (t) => [primaryKey({ columns: [t.date, t.base, t.quote, t.source] })],
);

/** Outbox: one entry per aggregate write, in the same DB transaction. Feeds sync (M3). */
export const changeLog = sqliteTable(
  'change_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entity: text('entity', {
      enum: ['account', 'category', 'transaction', 'schedule', 'fx_rate'],
    }).notNull(),
    entityId: text('entity_id').notNull(),
    op: text('op', { enum: ['upsert', 'delete'] }).notNull(),
    changedAt: integer('changed_at').notNull(),
    syncedAt: integer('synced_at'),
  },
  (t) => [index('change_log_unsynced_idx').on(t.syncedAt)],
);

/**
 * AI harness · correction log: a suggested category the user changed (the training labels).
 * This iPhone only for now (not in the change log).
 */
export const categoryCorrections = sqliteTable('category_corrections', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  transactionId: text('transaction_id').notNull(),
  kind: text('kind', { enum: ['expense', 'income'] }).notNull(),
  description: text('description').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull(),
  accountId: text('account_id').notNull(),
  suggestedCategoryId: text('suggested_category_id').notNull(),
  suggestedConfidence: real('suggested_confidence').notNull(),
  modelVersion: text('model_version').notNull(),
  finalCategoryId: text('final_category_id').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Device settings as JSON values (base currency, setup progress). Not in the change log. */
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
});
