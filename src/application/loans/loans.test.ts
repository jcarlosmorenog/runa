import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { ACCOUNTS, MXN, SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { confirmOccurrence, undoOccurrence } from '../schedules/confirm-occurrence';
import { type LoanDraft, createLoan } from './create-loan';
import { loanOwed, loanSchedule } from './loan-payments';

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
