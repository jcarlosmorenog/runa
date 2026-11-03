import type { Categorization } from '../ai/categorize';
import type { FxRate } from '../money';
import type { LocalDate } from '../time/local-date';
import type { InvestmentDetail } from './investment';
import type { Posting } from './posting';

export const TRANSACTION_KINDS = [
  'expense',
  'income',
  'transfer',
  'exchange',
  'card_payment',
  'loan_payment',
  'asset_purchase',
  'investment_buy',
  'investment_sell',
  'revaluation',
  'asset_sale',
  'lending',
  'lending_repayment',
  'adjustment',
  'opening_balance',
] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

export const TRANSACTION_STATUSES = ['scheduled', 'pending', 'cleared', 'void'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const TRANSACTION_SOURCES = ['manual', 'schedule', 'ai'] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

/** What a posting builder produces. The use case adds id, date, status and description. */
export type TransactionDraft = {
  readonly kind: TransactionKind;
  readonly postings: readonly Posting[];
  /** Set on exchanges only: received ÷ sent. */
  readonly fxRate: FxRate | null;
};

/** An interest-free installment plan (MSI) on a card purchase (S3). The total is the purchase. */
export type Installments = {
  readonly months: number;
  /** The cut date of the statement that bills the first installment. */
  readonly firstStatement: LocalDate;
};

/** One user action, as stored: a draft plus when, status and labels. */
export type Transaction = TransactionDraft & {
  readonly id: string;
  /** Display number (#10482), assigned when first saved. */
  readonly seq: number | null;
  /** The day it belongs to in the user's time zone. */
  readonly occurredOn: LocalDate;
  /** Exact instant, epoch milliseconds. */
  readonly occurredAt: number;
  /** IANA time zone where it was recorded, e.g. America/Mexico_City. */
  readonly timeZone: string;
  readonly status: TransactionStatus;
  readonly description: string;
  /** Movement label on transfers, exchanges and card payments only. */
  readonly labelCategoryId: string | null;
  readonly source: TransactionSource;
  readonly scheduleId: string | null;
  /** Card expenses paid in MSI only. */
  readonly installments: Installments | null;
  /** Investment buys, sells, revaluations and opening holdings only (Flow 5 F). */
  readonly investment?: InvestmentDetail | null;
  /** Expense / income: who chose the category (AI harness); absent on older entries. */
  readonly categorization?: Categorization | null;
};
