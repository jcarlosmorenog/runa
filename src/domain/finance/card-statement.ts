import type { CreditCardTerms } from '../accounts';
import type { TransactionKind } from '../ledger/transaction';
import { type CurrencyCode, type Money, add, money, negate, subtract } from '../money';
import { type LocalDate, addDays, clampedDay, dateParts, daysBetween } from '../time';

/** One posting on the card, as the statement math needs it. */
export type CardMovement = {
  readonly occurredOn: LocalDate;
  readonly kind: TransactionKind;
  /** The card's leg: negative = more owed (a purchase), positive = less owed (a payment, a refund). */
  readonly amount: Money;
};

export type StatementStatus = 'paid' | 'partial' | 'unpaid' | 'nothing_due';

/** One closed statement (Flow 5 D). */
export type Statement = {
  readonly opensOn: LocalDate;
  readonly closedOn: LocalDate;
  readonly dueOn: LocalDate;
  /** Payments count toward it until this day (the next cut). */
  readonly paymentsThrough: LocalDate;
  /** Purchases minus refunds in the period. */
  readonly charges: Money;
  /** Interest-free installments billed on it (joins with MSI). */
  readonly msiDue: Money;
  readonly calculated: Money;
  /** The override when the user typed one for this statement, else `calculated`. */
  readonly toPay: Money;
  readonly overridden: boolean;
  /** Payments after its cut, until the next cut. */
  readonly paid: Money;
  /** The day of the last of those payments. */
  readonly lastPaymentOn: LocalDate | null;
  readonly status: StatementStatus;
};

/** Card due badge (Flow 5 · Shared parts). null = nothing owed on the statement. */
export type DueBadge = 'due' | 'soon' | 'today' | 'overdue' | 'paid' | null;

export type CardStatus = {
  readonly limit: Money | null;
  /** What is owed today (≥ 0). */
  readonly owed: Money;
  /** Overpaid: money in favor (≥ 0). */
  readonly credit: Money;
  /** Limit − owed; negative when over the limit. */
  readonly available: Money | null;
  readonly cycle: {
    readonly opensOn: LocalDate;
    readonly closesOn: LocalDate;
    readonly spend: Money;
  };
  /** The last closed statement (the one being paid now). */
  readonly statement: Statement;
  /** What's left of it to avoid interest (≥ 0). */
  readonly toPay: Money;
  readonly daysLeft: number;
  readonly badge: DueBadge;
  /** Closed statements, newest first. */
  readonly history: readonly Statement[];
};

/** "Soon" from this many days before the due date (amber badge). */
const SOON_DAYS = 5;
const HISTORY = 12;
/** Kinds that bring money into the card from another account: payments. */
const PAYMENT_KINDS: ReadonlySet<TransactionKind> = new Set([
  'card_payment',
  'transfer',
  'exchange',
]);
/** Not charges or payments: the starting point and corrections. */
const IGNORED_KINDS: ReadonlySet<TransactionKind> = new Set(['opening_balance', 'adjustment']);

/** The cut on or before `day`. */
export function lastCut(day: LocalDate, statementDay: number): LocalDate {
  const { year, month } = dateParts(day);
  const thisMonth = clampedDay(year, month, statementDay);
  if (thisMonth <= day) return thisMonth;
  return month === 1
    ? clampedDay(year - 1, 12, statementDay)
    : clampedDay(year, month - 1, statementDay);
}

function previousCut(cut: LocalDate, statementDay: number): LocalDate {
  return lastCut(addDays(cut, -1), statementDay);
}

function nextCut(cut: LocalDate, statementDay: number): LocalDate {
  const { year, month } = dateParts(cut);
  return month === 12
    ? clampedDay(year + 1, 1, statementDay)
    : clampedDay(year, month + 1, statementDay);
}

/** The first `dueDay` after the cut. */
function dueAfter(cut: LocalDate, dueDay: number): LocalDate {
  const { year, month } = dateParts(cut);
  const same = clampedDay(year, month, dueDay);
  if (same > cut) return same;
  return month === 12 ? clampedDay(year + 1, 1, dueDay) : clampedDay(year, month + 1, dueDay);
}

const isPayment = (m: CardMovement) => PAYMENT_KINDS.has(m.kind) && m.amount.amountMinor > 0;
const isCharge = (m: CardMovement) => !IGNORED_KINDS.has(m.kind) && !isPayment(m);
const within = (m: CardMovement, after: LocalDate, through: LocalDate) =>
  m.occurredOn > after && m.occurredOn <= through;
const max0 = (amount: Money) => (amount.amountMinor < 0 ? money(0, amount.currency) : amount);

function sum(movements: readonly CardMovement[], code: CurrencyCode, sign: 1 | -1): Money {
  return movements.reduce(
    (total, m) => add(total, sign === 1 ? m.amount : negate(m.amount)),
    money(0, code),
  );
}

/**
 * R13 / Flow 5 D: the card's statement, what to pay to avoid interest and by when.
 * To pay = statement charges + installments due − payments since the cut (never below 0).
 */
export function cardStatus({
  terms,
  currency: code,
  balance,
  movements,
  today,
}: {
  terms: CreditCardTerms;
  currency: CurrencyCode;
  /** The card's balance today (negative = owed). */
  balance: Money;
  movements: readonly CardMovement[];
  today: LocalDate;
}): CardStatus {
  const zero = money(0, code);
  const statementFor = (cut: LocalDate): Statement => {
    const opensAfter = previousCut(cut, terms.statementDay);
    const following = nextCut(cut, terms.statementDay);
    const charges = sum(
      movements.filter((m) => isCharge(m) && within(m, opensAfter, cut)),
      code,
      -1,
    );
    const calculated = max0(charges);
    const overridden = terms.statementOverride !== null && terms.statementOverrideFor === cut;
    const toPay = overridden ? terms.statementOverride! : calculated;
    const payments = movements.filter((m) => isPayment(m) && within(m, cut, following));
    const paid = sum(payments, code, 1);
    const lastPaymentOn = payments.reduce<LocalDate | null>(
      (last, m) => (last === null || m.occurredOn > last ? m.occurredOn : last),
      null,
    );
    const status: StatementStatus =
      toPay.amountMinor === 0
        ? 'nothing_due'
        : paid.amountMinor >= toPay.amountMinor
          ? 'paid'
          : paid.amountMinor > 0
            ? 'partial'
            : 'unpaid';
    return {
      opensOn: addDays(opensAfter, 1),
      closedOn: cut,
      dueOn: dueAfter(cut, terms.dueDay),
      paymentsThrough: following,
      charges,
      msiDue: zero,
      calculated,
      toPay,
      overridden,
      paid,
      lastPaymentOn,
      status,
    };
  };

  const cut = lastCut(today, terms.statementDay);
  const statement = statementFor(cut);
  const closesOn = nextCut(cut, terms.statementDay);
  const spend = max0(
    sum(
      movements.filter((m) => isCharge(m) && within(m, cut, closesOn)),
      code,
      -1,
    ),
  );

  // History: every closed statement since the card's first movement (at most a year).
  const first = movements.reduce<LocalDate | null>(
    (min, m) => (min === null || m.occurredOn < min ? m.occurredOn : min),
    null,
  );
  const history: Statement[] = [statement];
  for (
    let c = previousCut(cut, terms.statementDay);
    first && c >= first && history.length < HISTORY;
  ) {
    history.push(statementFor(c));
    c = previousCut(c, terms.statementDay);
  }

  const owed = max0(negate(balance));
  const credit = max0(balance);
  const toPay = max0(subtract(statement.toPay, statement.paid));
  const daysLeft = daysBetween(today, statement.dueOn);
  const badge: DueBadge =
    statement.toPay.amountMinor === 0
      ? null
      : toPay.amountMinor === 0
        ? 'paid'
        : daysLeft < 0
          ? 'overdue'
          : daysLeft === 0
            ? 'today'
            : daysLeft <= SOON_DAYS
              ? 'soon'
              : 'due';

  return {
    limit: terms.creditLimit,
    owed,
    credit,
    available: terms.creditLimit ? subtract(terms.creditLimit, owed) : null,
    cycle: { opensOn: addDays(cut, 1), closesOn, spend },
    statement,
    toPay,
    daysLeft,
    badge,
    history,
  };
}
