import type { FxRate } from '../money';
import type { Posting } from './posting';

export type TransactionKind =
  | 'expense'
  | 'income'
  | 'transfer'
  | 'exchange'
  | 'card_payment'
  | 'loan_payment'
  | 'asset_purchase'
  | 'investment_buy'
  | 'investment_sell'
  | 'revaluation'
  | 'asset_sale'
  | 'lending'
  | 'lending_repayment'
  | 'adjustment'
  | 'opening_balance';

export type TransactionStatus = 'scheduled' | 'pending' | 'cleared' | 'void';

/** What a posting builder produces. The use case adds id, date, status and description. */
export type TransactionDraft = {
  readonly kind: TransactionKind;
  readonly postings: readonly Posting[];
  /** Set on exchanges only: received ÷ sent. */
  readonly fxRate: FxRate | null;
};
