import { assertBalanced } from '../invariants';
import type { TransactionDraft, TransactionKind } from '../transaction';
import { buildAdjustment } from './adjustment';
import { buildAssetPurchase } from './asset-purchase';
import { buildAssetSale } from './asset-sale';
import { buildCardPayment } from './card-payment';
import { buildExchange } from './exchange';
import { buildExpense } from './expense';
import { buildIncome } from './income';
import { buildInvestmentBuy } from './investment-buy';
import { buildInvestmentSell } from './investment-sell';
import { buildLending, buildLendingRepayment } from './lending';
import { buildLoanPayment } from './loan-payment';
import { buildOpeningBalance } from './opening-balance';
import { buildRevaluation } from './revaluation';
import { buildTransfer } from './transfer';

// One posting builder per kind. A new kind = a new builder registered here (no switch on kinds).
const BUILDERS = {
  expense: buildExpense,
  income: buildIncome,
  transfer: buildTransfer,
  card_payment: buildCardPayment,
  exchange: buildExchange,
  opening_balance: buildOpeningBalance,
  adjustment: buildAdjustment,
  loan_payment: buildLoanPayment,
  asset_purchase: buildAssetPurchase,
  asset_sale: buildAssetSale,
  lending: buildLending,
  lending_repayment: buildLendingRepayment,
  investment_buy: buildInvestmentBuy,
  investment_sell: buildInvestmentSell,
  revaluation: buildRevaluation,
} satisfies Partial<Record<TransactionKind, (input: never) => TransactionDraft>>;

export type BuildableKind = keyof typeof BUILDERS;
export type BuilderInput<K extends BuildableKind> = Parameters<(typeof BUILDERS)[K]>[0];

/** Turns a user action into balanced postings. Throws DomainError if any invariant fails. */
export function buildTransaction<K extends BuildableKind>(
  kind: K,
  input: BuilderInput<K>,
): TransactionDraft {
  const build = BUILDERS[kind] as (input: BuilderInput<K>) => TransactionDraft;
  const draft = build(input);
  assertBalanced(draft.postings);
  return draft;
}
