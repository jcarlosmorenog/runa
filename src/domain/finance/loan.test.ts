import { mxn } from '@/testing/fixtures';

import { localDate } from '../time';
import {
  amortization,
  extraPaymentOptions,
  fixedPayment,
  paymentSplit,
  paymentsNeeded,
} from './loan';

// Golden numbers (CLAUDE.md, Notion Build plan): 300,000 · 12.5 % + 16 % VAT · 60 months.
const terms = { annualRate: '0.125', vatRate: '0.16', payment: mxn('7058.48') };

describe('loan math (French method, VAT on interest)', () => {
  test('golden: 300,000 · 12.5 % + 16 % VAT · 60 months → 7,058.48', () => {
    expect(fixedPayment(mxn(300000), '0.125', '0.16', 60)).toEqual(mxn('7058.48'));
  });

  test('first payment: interest on the balance, VAT on the interest, the rest to principal', () => {
    expect(paymentSplit(mxn(300000), terms)).toEqual({
      interest: mxn('3125.00'),
      vat: mxn('500.00'),
      principal: mxn('3433.48'),
      payment: mxn('7058.48'),
    });
  });

  test('60 monthly rows repay exactly the principal; the last one takes what is left', () => {
    const rows = amortization(mxn(300000), terms, localDate('2026-11-15'));
    expect(rows).toHaveLength(60);
    expect(rows[1]!.dueOn).toBe('2026-12-15');
    expect(rows.at(-1)).toMatchObject({ number: 60, dueOn: '2031-10-15', balanceAfter: mxn(0) });
    const principal = rows.reduce((sum, r) => sum + r.principal.amountMinor, 0);
    expect(principal).toBe(mxn(300000).amountMinor);
    // Rounding leaves the last payment within a few cents of the others.
    expect(Math.abs(rows.at(-1)!.payment.amountMinor - 705848)).toBeLessThan(100);
  });

  test('payments needed at a payment: the golden 60, and fewer after paying extra', () => {
    expect(paymentsNeeded(mxn(300000), terms)).toBe(60);
    expect(paymentsNeeded(mxn(280000), terms)).toBe(55);
    expect(paymentsNeeded(mxn(0), terms)).toBe(0);
  });

  test('without VAT or interest', () => {
    expect(fixedPayment(mxn(300000), '0.125', '0', 60)).toEqual(mxn('6749.38'));
    expect(fixedPayment(mxn(1200), '0', '0', 12)).toEqual(mxn(100));
  });

  test('a payment that does not cover the interest is refused', () => {
    expect(() => paymentSplit(mxn(300000), { ...terms, payment: mxn(3000) })).toThrow(
      expect.objectContaining({ code: 'invalid_loan' }),
    );
  });

  test('S11: 20,000 extra on 300,000 · reduce term ends sooner, reduce payment pays less', () => {
    const options = extraPaymentOptions(mxn(300000), terms, mxn(20000), localDate('2026-11-15'));
    expect(options.before).toMatchObject({ count: 60, lastDueOn: '2031-10-15' });
    expect(options.reduceTerm).toMatchObject({ payment: mxn('7058.48'), count: 55 });
    expect(options.reducePayment.count).toBe(60);
    expect(options.reducePayment.payment).toEqual(fixedPayment(mxn(280000), '0.125', '0.16', 60));
    // Both save interest; ending sooner saves more.
    const saved = (o: { interest: { amountMinor: number } }) =>
      options.before.interest.amountMinor - o.interest.amountMinor;
    expect(saved(options.reducePayment)).toBeGreaterThan(0);
    expect(saved(options.reduceTerm)).toBeGreaterThan(saved(options.reducePayment));
  });

  test('S11: paying everything left ends the loan; more than that is refused', () => {
    const options = extraPaymentOptions(mxn(5000), terms, mxn(5000), localDate('2026-11-15'));
    expect(options.reduceTerm).toMatchObject({ count: 0, lastDueOn: null, interest: mxn(0) });
    expect(() => extraPaymentOptions(mxn(5000), terms, mxn(5001), localDate('2026-11-15'))).toThrow(
      expect.objectContaining({ code: 'invalid_amount' }),
    );
  });
});
