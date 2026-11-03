import { localDate } from '@/domain/time';

import { ACCOUNTS, CATEGORIES, MXN, USD, mxn, usd } from './fixtures';
import { TEST_CARD, type createTestServices } from './test-services';

/** One of the scenario iPhones (a createTestServices result). */
export type ScenarioServices = Awaited<ReturnType<typeof createTestServices>>;

/** The day S2–S11 are recorded on, and that day's Banxico rate. */
export const SCENARIO_DAY = localDate('2026-10-15');
export const SCENARIO_RATES = [{ date: '2026-10-15', base: 'USD', quote: 'MXN', rate: '18.55' }];

/** S2–S11 as the owner records them (S1's accounts and categories come with the phone). */
export async function recordScenarios(s: ScenarioServices) {
  // S2 · food.
  await s.recordEntry({
    kind: 'expense',
    accountId: ACCOUNTS.bbva,
    categoryId: CATEGORIES.food,
    amount: mxn(250),
    description: 'Tacos',
    day: SCENARIO_DAY,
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
    day: SCENARIO_DAY,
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
    nextPaymentOn: SCENARIO_DAY,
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
    occurredOn: SCENARIO_DAY,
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
    occurredOn: SCENARIO_DAY,
  });
  await s.revalueInvestment({
    id: 'tx-reval',
    accountId: 'acc-schwab',
    occurredOn: SCENARIO_DAY,
    prices: [{ symbol: 'NVDA', price: '198' }],
    total: null,
  });
  // S6 · cash withdrawal with an ATM fee · S7 · pay the card · S9 · USD → MXN.
  const move = { description: '', day: SCENARIO_DAY };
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
    day: SCENARIO_DAY,
  });
}

/** What the owner reads on each screen that the scenarios touch. */
export async function scenarioSnapshot({ ledger }: ScenarioServices) {
  const balances = await ledger.accountBalances().get();
  const loan = await ledger.loan('acc-loan').get();
  const investment = await ledger.investment('acc-schwab').get();
  return {
    balances: Object.fromEntries(balances.map((b) => [b.account.name, b.balance])),
    month: await ledger.monthToDate(SCENARIO_DAY).get(),
    netWorth: await ledger.netWorth(SCENARIO_DAY).get(),
    today: (await ledger.dayEntries(SCENARIO_DAY).get()).map((e) => e.id).sort(),
    loan: loan && { owed: loan.owed, left: loan.left, paid: loan.paid, next: loan.next?.id },
    investment: investment && {
      value: investment.value,
      gain: investment.gain,
      holdings: investment.holdings,
    },
    card: await ledger.cardStatus('acc-card', SCENARIO_DAY).get(),
  };
}
