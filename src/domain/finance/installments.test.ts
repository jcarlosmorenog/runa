import { mxn } from '@/testing/fixtures';

import { localDate } from '../time';
import {
  billedInstallments,
  firstStatementFor,
  installmentAmounts,
  installmentSchedule,
} from './installments';

describe('MSI installments (S3)', () => {
  test('12,000 over 12 months is 12 × 1,000; odd totals put the cents on the last one', () => {
    expect(installmentAmounts(mxn(12000), 12)).toEqual(Array(12).fill(mxn(1000)));
    const odd = installmentAmounts(mxn(1000), 3);
    expect(odd).toEqual([mxn(333.33), mxn(333.33), mxn(333.34)]);
    expect(odd.reduce((sum, m) => sum + m.amountMinor, 0)).toBe(100000);
  });

  test('the first installment lands on the next statement after the purchase', () => {
    expect(firstStatementFor(localDate('2026-07-12'), 28)).toBe('2026-07-28');
    expect(firstStatementFor(localDate('2026-07-28'), 28)).toBe('2026-07-28');
    expect(firstStatementFor(localDate('2026-07-29'), 28)).toBe('2026-08-28');
    expect(firstStatementFor(localDate('2026-12-30'), 28)).toBe('2027-01-28');
  });

  test('schedule: one statement per month, short months clamped to their last day', () => {
    const plan = { months: 3, firstStatement: localDate('2026-12-31') };
    expect(installmentSchedule(mxn(300), plan, 31).map((i) => [i.number, i.statement])).toEqual([
      [1, '2026-12-31'],
      [2, '2027-01-31'],
      [3, '2027-02-28'],
    ]);
  });

  test('billed so far: the TV bought 12 Jul, first on the Jul statement, is 3 of 12 in Oct', () => {
    const plan = { months: 12, firstStatement: localDate('2026-07-28') };
    expect(billedInstallments(plan, localDate('2026-10-14'), 28)).toBe(3);
    expect(billedInstallments(plan, localDate('2026-07-27'), 28)).toBe(0);
  });
});
