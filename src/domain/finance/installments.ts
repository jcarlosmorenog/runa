import type { Installments } from '../ledger/transaction';
import { type Money, money, roundToMinor, subtract, toMajor } from '../money';
import { type LocalDate, clampedDay, dateParts } from '../time';
import { lastCut } from './card-cycle';

export type { Installments };

export const INSTALLMENT_CHOICES = [3, 6, 9, 12, 18, 24] as const;
export const MIN_INSTALLMENTS = 2;
export const MAX_INSTALLMENTS = 48;

/** The first cut on or after the purchase day: its statement bills installment 1. */
export function firstStatementFor(purchasedOn: LocalDate, statementDay: number): LocalDate {
  const cut = lastCut(purchasedOn, statementDay);
  if (cut === purchasedOn) return cut;
  const { year, month } = dateParts(cut);
  return month === 12
    ? clampedDay(year + 1, 1, statementDay)
    : clampedDay(year, month + 1, statementDay);
}

/**
 * Splits the purchase into equal installments, rounded once to minor units; the last one takes
 * the rounding difference so they add up exactly (12,000 / 12 → 12 × 1,000).
 */
export function installmentAmounts(total: Money, months: number): Money[] {
  const each = roundToMinor(toMajor(total).div(months), total.currency);
  const last = subtract(total, money(each.amountMinor * (months - 1), total.currency));
  return [...Array.from({ length: months - 1 }, () => each), last];
}

export type Installment = {
  /** 1-based. */
  readonly number: number;
  /** The cut date of the statement that bills it. */
  readonly statement: LocalDate;
  readonly amount: Money;
};

/** The cut dates that bill each installment: one statement per month from the first. */
export function installmentStatements(
  plan: Installments,
  statementDay = dateParts(plan.firstStatement).day,
): LocalDate[] {
  const { year, month } = dateParts(plan.firstStatement);
  return Array.from({ length: plan.months }, (_, i) => {
    const m = month - 1 + i;
    return clampedDay(year + Math.floor(m / 12), (m % 12) + 1, statementDay);
  });
}

export function installmentSchedule(
  total: Money,
  plan: Installments,
  statementDay?: number,
): Installment[] {
  const statements = installmentStatements(plan, statementDay);
  return installmentAmounts(total, plan.months).map((amount, i) => ({
    number: i + 1,
    statement: statements[i]!,
    amount,
  }));
}

/** How many installments are billed on statements that closed on or before `day`. */
export function billedInstallments(
  plan: Installments,
  day: LocalDate,
  statementDay?: number,
): number {
  return installmentStatements(plan, statementDay).filter((cut) => cut <= day).length;
}
