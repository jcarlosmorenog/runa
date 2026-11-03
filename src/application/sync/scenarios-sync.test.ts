import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, MXN, USD, mxn, usd } from '@/testing/fixtures';
import { DEMO_CODE, DemoEmailAuth, InMemorySyncServer } from '@/testing/sync-devices';
import { TEST_CARD, createTestServices } from '@/testing/test-services';

type Services = Awaited<ReturnType<typeof createTestServices>>;

const TODAY = localDate('2026-10-15');
const RATES = [{ date: '2026-10-15', base: 'USD', quote: 'MXN', rate: '18.55' }];
const OWNER = { id: 'u1', email: 'owner@runa.app', createdAt: Date.UTC(2026, 9, 1) };

/** One iPhone signed in to the shared server; `fresh` = a new install (Flow 1 · Sign in). */
async function phone(server: InMemorySyncServer, fresh: boolean) {
  return createTestServices({
    calendar: new FakeCalendar(TODAY),
    rates: RATES,
    fresh,
    backend: { kind: 'demo', transport: server, auth: new DemoEmailAuth(fresh ? null : OWNER) },
  });
}

/** S2–S11 as the owner records them (S1's accounts and categories come with the phone). */
async function recordScenarios(s: Services) {
  // S2 · food.
  await s.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: 'Tacos',
    day: TODAY,
  });
  // S3 · TV in 12 interest-free installments.
  await s.createAccount({
    id: 'acc-card',
    openingId: 'open-card',
    kind: 'credit_card',
    name: 'Oro',
    institution: null,
    currency: MXN,
    balance: mxn(0),
    color: 'purple',
    cardTerms: {
      creditLimit: mxn(80000),
      statementDay: 28,
      dueDay: 19,
      last4: null,
      statementOverride: null,
      statementOverrideFor: null,
    },
  });
  await s.recordEntry({
    kind: 'expense',
    accountId: 'acc-card',
    categoryId: CATEGORIES.food,
    amount: mxn(12000),
    description: 'TV',
    day: TODAY,
    installments: 12,
  });
  // S4 + S10 · the car loan; the first payment confirmed with the bank's split.
  await s.createLoan({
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
    nextPaymentOn: TODAY,
    payFromAccountId: ACCOUNTS.bbva,
    color: 'pink',
  });
  const loan = await s.ledger.loan('acc-loan').get();
  await s.confirmOccurrence({
    id: loan!.next!.id,
    split: { principal: mxn('3500.00'), interest: mxn('3125.00'), vat: mxn('500.00') },
  });
  // S11 · 20,000 extra to principal, fewer payments.
  await s.recordExtraPayment({
    id: 'extra-1',
    loanAccountId: 'acc-loan',
    fromAccountId: ACCOUNTS.bbva,
    amount: mxn(20000),
    occurredOn: TODAY,
    apply: 'term',
  });
  // S5 · 10 NVDA at 180 from Wise USD, then revalued to 198.
  await s.createInvestment({
    id: 'acc-schwab',
    openingId: 'open-schwab',
    name: 'Schwab',
    institution: null,
    currency: USD,
    trackBy: 'holdings',
    holdings: [],
    cash: usd(0),
    color: 'teal',
  });
  await s.buyHolding({
    id: 'tx-buy',
    accountId: 'acc-schwab',
    symbol: 'NVDA',
    quantity: '10',
    price: '180',
    fee: null,
    fromAccountId: ACCOUNTS.wiseUsd,
    occurredOn: TODAY,
  });
  await s.revalueInvestment({
    id: 'tx-reval',
    accountId: 'acc-schwab',
    occurredOn: TODAY,
    prices: [{ symbol: 'NVDA', price: '198' }],
    total: null,
  });
  // S6 · cash withdrawal with an ATM fee · S7 · pay the card · S9 · USD → MXN.
  const move = { description: '', day: TODAY };
  await s.recordTransfer({
    ...move,
    fromAccountId: ACCOUNTS.bbva,
    toAccountId: ACCOUNTS.cash,
    amount: mxn(2000),
    fee: mxn(35),
  });
  await s.recordTransfer({
    ...move,
    fromAccountId: ACCOUNTS.bbva,
    toAccountId: TEST_CARD,
    amount: mxn(5000),
  });
  await s.recordTransfer({
    ...move,
    fromAccountId: ACCOUNTS.wiseUsd,
    toAccountId: ACCOUNTS.bbva,
    amount: usd(500),
    received: mxn(9200),
  });
  // S8 · USD salary, converted at the day's rate.
  await s.recordEntry({
    kind: 'income',
    accountId: ACCOUNTS.wiseUsd,
    categoryId: CATEGORIES.salary,
    amount: usd(3000),
    description: 'Salary',
    day: TODAY,
  });
}

/** What the owner reads on each screen that the scenarios touch. */
async function snapshot({ ledger }: Services) {
  const balances = await ledger.accountBalances().get();
  const loan = await ledger.loan('acc-loan').get();
  const investment = await ledger.investment('acc-schwab').get();
  return {
    balances: Object.fromEntries(balances.map((b) => [b.account.name, b.balance])),
    month: await ledger.monthToDate(TODAY).get(),
    netWorth: await ledger.netWorth(TODAY).get(),
    today: (await ledger.dayEntries(TODAY).get()).map((e) => e.id).sort(),
    loan: loan && { owed: loan.owed, left: loan.left, paid: loan.paid, next: loan.next?.id },
    investment: investment && {
      value: investment.value,
      gain: investment.gain,
      holdings: investment.holdings,
    },
    card: await ledger.cardStatus('acc-card', TODAY).get(),
  };
}

describe('Scenarios after a sync (Scenario test pass S1–S11)', () => {
  test('a new iPhone restores S2–S11 and reads the same numbers everywhere', async () => {
    const server = new InMemorySyncServer();
    const a = await phone(server, false);
    await recordScenarios(a);
    await a.syncNow();
    expect(await a.sync.pendingCount().get()).toBe(0);

    const b = await phone(server, true);
    await b.sendSignInCode(OWNER.email);
    await b.verifySignIn(OWNER.email, DEMO_CODE);
    expect(await b.restoreData()).toEqual({ restored: true });

    const restored = await snapshot(b);
    expect(restored).toEqual(await snapshot(a));
    // Golden numbers on the restored phone.
    expect(restored.loan).toMatchObject({ owed: mxn('276500.00'), paid: 1 });
    expect(restored.investment).toMatchObject({ value: usd(1980), gain: usd(180) });
    // Wise USD: −1,800 (S5) − 500 (S9) + 3,000 (S8).
    expect(restored.balances.Wise).toEqual(usd(700));
    // Income 3,000 USD × 18.55; expenses: food, TV, ATM fee, loan interest + VAT (R8).
    expect(restored.month).toMatchObject({
      income: mxn(55650),
      expenses: mxn(250 + 12000 + 35 + 3625),
    });
  });
});
