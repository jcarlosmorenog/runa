import type { LoanTerms } from '../accounts/loan-terms';
import { DomainError } from '../errors';
import { type Money, money, roundToMinor, subtract, toMajor } from '../money';
import { Dec } from '../money/decimal';
import { occurrence } from '../schedules/recurrence';
import type { LocalDate } from '../time';

export type { LoanTerms };

/** VAT charged on loan interest in Mexico (Flow 5 B: on by default). */
export const INTEREST_VAT_RATE = '0.16';

/** One payment's split (S10): principal lowers the loan; interest and VAT are expenses. */
export type LoanSplit = {
  readonly principal: Money;
  readonly interest: Money;
  readonly vat: Money;
};

export type AmortizationRow = LoanSplit & {
  /** 1 = the next payment from the balance given. */
  readonly number: number;
  readonly dueOn: LocalDate;
  readonly payment: Money;
  readonly balanceAfter: Money;
};

const monthly = (annualRate: string) => new Dec(annualRate).div(12);

/**
 * The fixed payment that repays `balance` in `count` months (French method). Interest is charged
 * monthly on the remaining principal and VAT on the interest, so the effective monthly rate is
 * rate ÷ 12 × (1 + VAT). Golden: 300,000 · 12.5 % + 16 % VAT · 60 → 7,058.48.
 */
export function fixedPayment(
  balance: Money,
  annualRate: string,
  vatRate: string,
  count: number,
): Money {
  if (!Number.isInteger(count) || count < 1) {
    throw new DomainError('invalid_loan', `A loan needs at least 1 payment, got ${count}`);
  }
  const principal = toMajor(balance);
  const r = monthly(annualRate).times(new Dec(1).plus(vatRate));
  if (r.isZero()) return roundToMinor(principal.div(count), balance.currency);
  const factor = new Dec(1).minus(r.plus(1).pow(-count));
  return roundToMinor(principal.times(r).div(factor), balance.currency);
}

/**
 * Splits one payment on `balance`: interest on the balance for a month, VAT on that interest,
 * the rest to principal. Each is rounded once. The last payment takes exactly what's left.
 */
export function paymentSplit(
  balance: Money,
  terms: Pick<LoanTerms, 'annualRate' | 'vatRate' | 'payment'>,
) {
  const interest = roundToMinor(
    toMajor(balance).times(monthly(terms.annualRate)),
    balance.currency,
  );
  const vat = roundToMinor(toMajor(interest).times(terms.vatRate), balance.currency);
  const rest = subtract(subtract(terms.payment, interest), vat);
  if (rest.amountMinor <= 0) {
    throw new DomainError('invalid_loan', 'The payment does not cover the interest and VAT');
  }
  const principal = rest.amountMinor >= balance.amountMinor ? balance : rest;
  return {
    principal,
    interest,
    vat,
    payment: money(
      principal.amountMinor + interest.amountMinor + vat.amountMinor,
      balance.currency,
    ),
  };
}

/**
 * How many payments repay `balance` at the fixed payment: n = −ln(1 − B·r ÷ P) ÷ ln(1 + r) on the
 * effective rate, rounded up (a sliver of a payment from rounding the payment doesn't count).
 */
export function paymentsNeeded(
  balance: Money,
  terms: Pick<LoanTerms, 'annualRate' | 'vatRate' | 'payment'>,
): number {
  if (balance.amountMinor <= 0) return 0;
  const principal = toMajor(balance);
  const payment = toMajor(terms.payment);
  const r = monthly(terms.annualRate).times(new Dec(1).plus(terms.vatRate));
  const exact = r.isZero()
    ? principal.div(payment)
    : (() => {
        const owed = new Dec(1).minus(principal.times(r).div(payment));
        if (!owed.isPositive()) {
          throw new DomainError('invalid_loan', 'The payment does not cover the interest and VAT');
        }
        return owed.ln().negated().div(r.plus(1).ln());
      })();
  const whole = exact.floor();
  return Math.max(
    1,
    exact.minus(whole).lessThan('0.001') ? whole.toNumber() : whole.toNumber() + 1,
  );
}

/**
 * The payments that repay `balance`, the first on `firstDueOn` and then monthly on the same day
 * (short months use their last day). The last one takes exactly what's left, so rounding never
 * adds a payment. Empty when nothing is owed.
 */
export function amortization(
  balance: Money,
  terms: Pick<LoanTerms, 'annualRate' | 'vatRate' | 'payment'>,
  firstDueOn: LocalDate,
): AmortizationRow[] {
  const count = paymentsNeeded(balance, terms);
  const rows: AmortizationRow[] = [];
  let left = balance;
  for (let k = 0; k < count && left.amountMinor > 0; k++) {
    const split = k === count - 1 ? lastSplit(left, terms) : paymentSplit(left, terms);
    left = subtract(left, split.principal);
    rows.push({
      ...split,
      number: k + 1,
      dueOn: occurrence(firstDueOn, { frequency: 'monthly' }, k),
      balanceAfter: left,
    });
  }
  return rows;
}

/** The final payment: what's left of the principal, with that month's interest and VAT. */
function lastSplit(balance: Money, terms: Pick<LoanTerms, 'annualRate' | 'vatRate'>) {
  const interest = roundToMinor(
    toMajor(balance).times(monthly(terms.annualRate)),
    balance.currency,
  );
  const vat = roundToMinor(toMajor(interest).times(terms.vatRate), balance.currency);
  return {
    principal: balance,
    interest,
    vat,
    payment: money(balance.amountMinor + interest.amountMinor + vat.amountMinor, balance.currency),
  };
}

/** Throws DomainError when the terms can't describe a loan. */
export function assertLoanTerms(terms: LoanTerms): void {
  const rate = new Dec(terms.annualRate);
  if (!rate.isFinite() || rate.isNegative() || rate.greaterThan(1)) {
    throw new DomainError(
      'invalid_loan',
      `The yearly rate must be 0–100 %, got ${terms.annualRate}`,
    );
  }
  if (terms.vatRate !== '0' && terms.vatRate !== INTEREST_VAT_RATE) {
    throw new DomainError('invalid_loan', `VAT on interest is 0 or 16 %, got ${terms.vatRate}`);
  }
  if (!Number.isInteger(terms.paymentsBefore) || terms.paymentsBefore < 0) {
    throw new DomainError('invalid_loan', 'Payments made before must be 0 or more');
  }
  if (terms.payment.amountMinor <= 0) {
    throw new DomainError('invalid_loan', 'The monthly payment must be more than 0');
  }
}

/** Where a loan is headed from a balance: the payment, how many are left, the last date, interest. */
export type LoanOutlook = {
  readonly payment: Money;
  readonly count: number;
  /** null when nothing is owed. */
  readonly lastDueOn: LocalDate | null;
  /** Interest still to pay (VAT not included). */
  readonly interest: Money;
};

export function loanOutlook(
  balance: Money,
  terms: Pick<LoanTerms, 'annualRate' | 'vatRate' | 'payment'>,
  firstDueOn: LocalDate,
): LoanOutlook {
  const rows = amortization(balance, terms, firstDueOn);
  return {
    payment: terms.payment,
    count: rows.length,
    lastDueOn: rows.at(-1)?.dueOn ?? null,
    interest: money(
      rows.reduce((sum, r) => sum + r.interest.amountMinor, 0),
      balance.currency,
    ),
  };
}

/**
 * S11: an extra payment goes 100 % to principal. Reduce term keeps the payment (it ends sooner);
 * reduce payment keeps the number of payments (each one is smaller).
 */
export function extraPaymentOptions(
  balance: Money,
  terms: Pick<LoanTerms, 'annualRate' | 'vatRate' | 'payment'>,
  extra: Money,
  firstDueOn: LocalDate,
): { before: LoanOutlook; reduceTerm: LoanOutlook; reducePayment: LoanOutlook } {
  if (extra.amountMinor <= 0 || extra.amountMinor > balance.amountMinor) {
    throw new DomainError('invalid_amount', 'An extra payment is more than 0, up to what is owed');
  }
  const before = loanOutlook(balance, terms, firstDueOn);
  const rest = subtract(balance, extra);
  const reduceTerm = loanOutlook(rest, terms, firstDueOn);
  const reducePayment =
    rest.amountMinor === 0
      ? reduceTerm
      : loanOutlook(
          rest,
          {
            ...terms,
            payment: fixedPayment(rest, terms.annualRate, terms.vatRate, before.count),
          },
          firstDueOn,
        );
  return { before, reduceTerm, reducePayment };
}
