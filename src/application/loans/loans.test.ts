import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { ACCOUNTS, MXN, SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { confirmOccurrence, undoOccurrence } from '../schedules/confirm-occurrence';
import { fixedPayment } from '@/domain/finance';

import { type LoanDraft, createLoan } from './create-loan';
import { deleteLoan, updateLoanTerms } from './edit-loan';
import { recordExtraPayment, undoExtraPayment } from './extra-payment';
import { loanOwed, loanSchedule } from './loan-payments';
import { loanTable } from './loan-table';

const TODAY = localDate('2026-10-14');

/** Golden loan: 300,000 left · 12.5 % + 16 % VAT · 60 of 60 left · first payment 15 Oct. */
const golden: LoanDraft = {
  id: 'acc-loan',
  openingId: 'open-loan',
  scheduleId: 'sch-loan',
  name: 'Crédito Auto',
  institution: 'BBVA',
  currency: MXN,
  owed: mxn(300000),
  annualRate: '0.125',
  vatOnInterest: true,
  paymentsLeft: 60,
  totalPayments: 60,
  nextPaymentOn: localDate('2026-10-15'),
  payFromAccountId: ACCOUNTS.bbva,
  color: 'pink',
};

async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar(TODAY) };
  await createLoan(deps, golden);
  const payments = async () => {
    const schedule = await loanSchedule(deps, golden.id);
    return repos.transactions.seriesTransactions(schedule!.id);
  };
  return { repos, deps, payments };
}

const legs = (t: { postings: readonly { role: string | null; amount: unknown }[] }) =>
  Object.fromEntries(t.postings.map((p) => [p.role ?? 'from', p.amount]));

describe('Loans (Flow 5 B, S10)', () => {
  test('a new loan owes its principal and plans 60 payments with their split', async () => {
    const { repos, deps, payments } = await setup();
    const loan = await repos.accounts.getAccount(golden.id);
    expect(loan?.loanTerms).toMatchObject({ payment: mxn('7058.48'), paymentsBefore: 0 });
    expect(await loanOwed(deps, loan!)).toEqual(mxn(300000));
    // Opening a loan is not an expense.
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));

    const planned = await payments();
    expect(planned).toHaveLength(60);
    expect(planned[0]).toMatchObject({
      kind: 'loan_payment',
      status: 'scheduled',
      occurredOn: '2026-10-15',
    });
    expect(legs(planned[0]!)).toEqual({
      from: mxn('-7058.48'),
      principal: mxn('3433.48'),
      interest: mxn('3125.00'),
      tax: mxn('500.00'),
    });
    expect(planned.at(-1)!.occurredOn).toBe('2031-09-15');
  });

  test('S10: confirm with the bank split; interest + VAT count in Net balance; the rest recalculates', async () => {
    const { repos, deps, payments } = await setup();
    const [first] = await payments();
    deps.calendar.setToday(localDate('2026-10-15'));

    const receipt = await confirmOccurrence(deps, {
      id: first!.id,
      split: { principal: mxn('3500.00'), interest: mxn('3125.00'), vat: mxn('500.00') },
    });

    expect(receipt.transaction.status).toBe('cleared');
    const loan = (await repos.accounts.getAccount(golden.id))!;
    expect(await loanOwed(deps, loan)).toEqual(mxn('296500.00'));
    expect((await repos.ledger.monthToDate(localDate('2026-10-15')).get()).expenses).toEqual(
      mxn('3625.00'),
    );
    // The next payment is planned from the real 296,500 left.
    const [, second] = await payments();
    expect(legs(second!).interest).toEqual(mxn('3088.54'));

    await undoOccurrence(deps, receipt);
    expect(await loanOwed(deps, loan)).toEqual(mxn(300000));
    expect((await payments()).filter((t) => t.status === 'scheduled')).toHaveLength(60);
  });

  test('without Pay from, no payments are scheduled', async () => {
    const repos = createSqliteTestRepositories();
    for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
    for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
    const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar(TODAY) };
    await createLoan(deps, { ...golden, payFromAccountId: null });
    expect(await loanSchedule(deps, golden.id)).toBeNull();
  });
});

describe('Extra payments and terms (Flow 5 E, S11)', () => {
  const extra = {
    id: 'extra-1',
    loanAccountId: golden.id,
    fromAccountId: ACCOUNTS.bbva,
    amount: mxn(20000),
    occurredOn: TODAY,
  };
  const scheduled = async (payments: () => Promise<{ status: string }[]>) =>
    (await payments()).filter((t) => t.status === 'scheduled');

  test('S11 reduce term: BBVA −20,000 · Loan +20,000, no Net balance; the plan ends sooner', async () => {
    const { repos, deps, payments } = await setup();
    const receipt = await recordExtraPayment(deps, { ...extra, apply: 'term' });

    const posted = await repos.transactions.getTransaction(receipt.transactionId);
    expect(legs(posted!)).toEqual({ from: mxn(-20000), principal: mxn(20000) });
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
    const loan = (await repos.accounts.getAccount(golden.id))!;
    expect(await loanOwed(deps, loan)).toEqual(mxn(280000));
    expect(loan.loanTerms?.payment).toEqual(mxn('7058.48'));
    expect(await scheduled(payments)).toHaveLength(55);

    await undoExtraPayment(deps, receipt);
    expect(await loanOwed(deps, loan)).toEqual(mxn(300000));
    expect(await scheduled(payments)).toHaveLength(60);
  });

  test('S11 reduce payment: same 60 payments, each smaller; Undo puts the payment back', async () => {
    const { repos, deps, payments } = await setup();
    const receipt = await recordExtraPayment(deps, { ...extra, apply: 'payment' });
    const smaller = fixedPayment(mxn(280000), '0.125', '0.16', 60);
    expect((await repos.accounts.getAccount(golden.id))?.loanTerms?.payment).toEqual(smaller);
    const plan = await scheduled(payments);
    expect(plan).toHaveLength(60);

    await undoExtraPayment(deps, receipt);
    expect((await repos.accounts.getAccount(golden.id))?.loanTerms?.payment).toEqual(
      mxn('7058.48'),
    );
  });

  test('paying all that is left ends the plan; more is refused', async () => {
    const { deps, payments } = await setup();
    await expect(
      recordExtraPayment(deps, { ...extra, amount: mxn(300001), apply: 'term' }),
    ).rejects.toMatchObject({ code: 'invalid_amount' });
    await recordExtraPayment(deps, { ...extra, amount: mxn(300000), apply: 'term' });
    expect(await scheduled(payments)).toHaveLength(0);
  });

  test('the table: paid rows keep the real split; balances include the extra payment', async () => {
    const { repos, deps, payments } = await setup();
    const [first] = await payments();
    deps.calendar.setToday(localDate('2026-10-15'));
    await confirmOccurrence(deps, {
      id: first!.id,
      split: { principal: mxn('3500.00'), interest: mxn('3125.00'), vat: mxn('500.00') },
    });
    await recordExtraPayment(deps, {
      ...extra,
      occurredOn: localDate('2026-10-15'),
      apply: 'term',
    });

    const table = loanTable((await repos.ledger.loan(golden.id).get())!);
    expect(table.rows[0]).toMatchObject({
      number: 1,
      state: 'paid',
      principal: mxn('3500.00'),
      balanceAfter: mxn('296500.00'),
    });
    expect(table.rows[1]).toMatchObject({ number: 2, state: 'next', dueOn: '2026-11-15' });
    // 296,500 − 20,000 extra = 276,500 before the next payment.
    expect(table.rows[1]!.balanceAfter.amountMinor).toBe(
      27650000 - table.rows[1]!.principal.amountMinor,
    );
    expect(table.rows.at(-1)!.balanceAfter).toEqual(mxn(0));
    expect(table.interestPaid).toEqual(mxn('3125.00'));
    expect(table.vatPaid).toEqual(mxn('500.00'));
  });

  test('Edit terms: a new rate recalculates the payments left; the total stays 60', async () => {
    const { repos, deps, payments } = await setup();
    await updateLoanTerms(deps, golden.id, {
      annualRate: '0.11',
      vatOnInterest: true,
      paymentsLeft: 60,
    });
    const terms = (await repos.accounts.getAccount(golden.id))?.loanTerms;
    expect(terms).toMatchObject({
      annualRate: '0.11',
      totalPayments: 60,
      payment: fixedPayment(mxn(300000), '0.11', '0.16', 60),
    });
    const [next] = await scheduled(payments);
    expect(legs(next as never).interest).toEqual(mxn('2750.00'));
  });

  test('a loan with no payments made can be deleted with its series', async () => {
    const { repos, deps, payments } = await setup();
    await deleteLoan(deps, golden.id);
    expect(await repos.accounts.getAccount(golden.id)).toBeNull();
    expect(await loanSchedule(deps, golden.id)).toBeNull();
    expect(await payments().catch(() => [])).toHaveLength(0);
  });

  test('a loan with payments made cannot be deleted', async () => {
    const { deps } = await setup();
    await recordExtraPayment(deps, { ...extra, apply: 'term' });
    await expect(deleteLoan(deps, golden.id)).rejects.toMatchObject({ code: 'has_entries' });
  });
});
