import { MXN, mxn } from '@/testing/fixtures';

import type { CreditCardTerms } from '../accounts';
import type { TransactionKind } from '../ledger/transaction';
import { localDate } from '../time';
import { type CardMovement, cardStatus, lastCut } from './card-statement';

const terms: CreditCardTerms = {
  creditLimit: mxn(80000),
  statementDay: 28,
  dueDay: 19,
  last4: '4471',
  statementOverride: null,
  statementOverrideFor: null,
};
const day = localDate;
const move = (on: string, kind: TransactionKind, amount: number): CardMovement => ({
  occurredOn: day(on),
  kind,
  amount: mxn(amount),
});

// The Flow 5 D mock: Sep statement 7,320.00, due 19 Oct; this cycle's spend 6,120.50.
const movements = [
  move('2026-09-01', 'opening_balance', -20000),
  move('2026-09-05', 'expense', -5000),
  move('2026-09-20', 'expense', -2500),
  move('2026-09-21', 'income', 180), // a refund lowers the charges
  move('2026-10-02', 'expense', -1240),
  move('2026-10-08', 'expense', -4880.5),
];
const balance = mxn(-20000 - 5000 - 2500 + 180 - 1240 - 4880.5);

describe('cardStatus (R13, Flow 5 D)', () => {
  test('To pay, due date and badge for the last closed statement', () => {
    const status = cardStatus({
      terms,
      currency: MXN,
      balance,
      movements,
      today: day('2026-10-14'),
    });
    expect(status.statement).toMatchObject({
      opensOn: day('2026-08-29'),
      closedOn: day('2026-09-28'),
      dueOn: day('2026-10-19'),
      charges: mxn(7320),
      toPay: mxn(7320),
      status: 'unpaid',
    });
    expect(status.toPay).toEqual(mxn(7320));
    expect(status.daysLeft).toBe(5);
    expect(status.badge).toBe('soon');
    expect(status.cycle).toEqual({
      opensOn: day('2026-09-29'),
      closesOn: day('2026-10-28'),
      spend: mxn(6120.5),
    });
    expect(status.owed).toEqual(mxn(33440.5));
    expect(status.available).toEqual(mxn(80000 - 33440.5));
  });

  test('payments since the cut lower To pay; enough of them is Paid', () => {
    const partial = [...movements, move('2026-10-10', 'card_payment', 3000)];
    const s1 = cardStatus({
      terms,
      currency: MXN,
      balance,
      movements: partial,
      today: day('2026-10-14'),
    });
    expect(s1.toPay).toEqual(mxn(4320));
    expect(s1.statement.status).toBe('partial');

    const paid = [...movements, move('2026-10-10', 'card_payment', 7320)];
    const s2 = cardStatus({
      terms,
      currency: MXN,
      balance,
      movements: paid,
      today: day('2026-10-14'),
    });
    expect(s2.toPay).toEqual(mxn(0));
    expect(s2.badge).toBe('paid');
    expect(s2.statement.lastPaymentOn).toBe('2026-10-10');
    expect(s2.cycle.spend).toEqual(mxn(6120.5)); // payments aren't spend
  });

  test('badges: more than 5 days, today, overdue; nothing owed = no badge', () => {
    const at = (today: string, list = movements) =>
      cardStatus({ terms, currency: MXN, balance, movements: list, today: day(today) }).badge;
    expect(at('2026-10-01')).toBe('due');
    expect(at('2026-10-19')).toBe('today');
    expect(at('2026-10-20')).toBe('overdue');
    expect(at('2026-10-14', [move('2026-10-02', 'expense', -100)])).toBeNull();
  });

  test('the typed amount replaces the calculation for its statement only (first one after setup)', () => {
    const typed = {
      ...terms,
      statementOverride: mxn(9320),
      statementOverrideFor: day('2026-09-28'),
    };
    const now = cardStatus({
      terms: typed,
      currency: MXN,
      balance,
      movements,
      today: day('2026-10-14'),
    });
    expect(now.statement).toMatchObject({
      toPay: mxn(9320),
      calculated: mxn(7320),
      overridden: true,
    });
    const later = cardStatus({
      terms: typed,
      currency: MXN,
      balance,
      movements,
      today: day('2026-11-02'),
    });
    expect(later.statement).toMatchObject({
      closedOn: day('2026-10-28'),
      toPay: mxn(6120.5),
      overridden: false,
    });
  });

  test('history lists closed statements newest first, back to the first movement', () => {
    const status = cardStatus({
      terms,
      currency: MXN,
      balance,
      movements,
      today: day('2026-11-02'),
    });
    expect(status.history.map((s) => [s.closedOn, s.toPay])).toEqual([
      [day('2026-10-28'), mxn(6120.5)],
      [day('2026-09-28'), mxn(7320)],
    ]);
  });

  test('a credit balance and over the limit', () => {
    const overpaid = cardStatus({
      terms,
      currency: MXN,
      balance: mxn(120),
      movements: [],
      today: day('2026-10-14'),
    });
    expect(overpaid.credit).toEqual(mxn(120));
    expect(overpaid.owed).toEqual(mxn(0));
    const over = cardStatus({
      terms,
      currency: MXN,
      balance: mxn(-81200),
      movements: [],
      today: day('2026-10-14'),
    });
    expect(over.available).toEqual(mxn(-1200));
  });
});

describe('lastCut', () => {
  test('a cut day past the month end uses its last day; due before the cut falls next month', () => {
    expect(lastCut(day('2026-03-05'), 31)).toBe('2026-02-28');
    expect(lastCut(day('2026-03-31'), 31)).toBe('2026-03-31');
    const early = cardStatus({
      terms: { ...terms, statementDay: 5, dueDay: 25 },
      currency: MXN,
      balance: mxn(0),
      movements: [],
      today: day('2026-10-14'),
    });
    expect(early.statement.dueOn).toBe('2026-10-25');
  });
});
