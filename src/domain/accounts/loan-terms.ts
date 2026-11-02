import type { Money } from '../money';

/** A loan's repayment terms (Data model · LOAN_TERMS). Part of the loan account. */
export type LoanTerms = {
  /** Yearly interest rate as a decimal string: 12.5 % = "0.125". */
  readonly annualRate: string;
  /** VAT on interest as a decimal string: "0.16", or "0" without VAT. */
  readonly vatRate: string;
  /** All payments of the loan, for "36 of 60 left"; null when unknown. */
  readonly totalPayments: number | null;
  /** Payments made before the loan was added to Runa (existing loans). */
  readonly paymentsBefore: number;
  /** The fixed monthly payment: principal + interest + VAT (French method). */
  readonly payment: Money;
  /** Where the scheduled payments come from; null = no scheduled payments. */
  readonly payFromAccountId: string | null;
};
