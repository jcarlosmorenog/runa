import { ACCOUNTS, CATEGORIES, mxn, usd } from '@/testing/fixtures';

import { DomainError } from '../../errors';
import { accountRef, categoryRef, posting, systemRef } from '../posting';
import { buildTransaction } from '.';

// Golden postings from Notion "6 · V1 Scenarios" (summary table).
describe('buildTransaction: golden scenarios', () => {
  test('S1 opening balance: BBVA +50,000 · Opening Balance −50,000', () => {
    expect(
      buildTransaction('opening_balance', { accountId: ACCOUNTS.bbva, balance: mxn(50000) }),
    ).toEqual({
      kind: 'opening_balance',
      postings: [
        posting(accountRef(ACCOUNTS.bbva), mxn(50000)),
        posting(systemRef('opening_balance'), mxn(-50000)),
      ],
      fxRate: null,
    });
  });

  test('Balance adjustment +50: Account +50 · Balance Adjustment −50', () => {
    expect(
      buildTransaction('adjustment', { accountId: ACCOUNTS.bbva, difference: mxn(50) }).postings,
    ).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(50)),
      posting(systemRef('balance_adjustment'), mxn(-50)),
    ]);
  });

  test('S1 card owed: Card −12,480 · Opening Balance +12,480; zero needs no transaction', () => {
    expect(
      buildTransaction('opening_balance', { accountId: 'acc-card', balance: mxn(-12480) }).postings,
    ).toEqual([
      posting(accountRef('acc-card'), mxn(-12480)),
      posting(systemRef('opening_balance'), mxn(12480)),
    ]);
    expect(() =>
      buildTransaction('opening_balance', { accountId: ACCOUNTS.bbva, balance: mxn(0) }),
    ).toThrow(DomainError);
  });

  test('S2 food spending: BBVA −250 · Food +250', () => {
    const draft = buildTransaction('expense', {
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(250),
    });

    expect(draft).toEqual({
      kind: 'expense',
      postings: [
        posting(accountRef(ACCOUNTS.bbva), mxn(-250)),
        posting(categoryRef(CATEGORIES.food), mxn(250)),
      ],
      fxRate: null,
    });
  });

  test('S6 cash withdrawal: BBVA −2,030 · Cash +2,000 · Fees +30 (fee)', () => {
    const draft = buildTransaction('transfer', {
      fromAccountId: ACCOUNTS.bbva,
      toAccountId: ACCOUNTS.cash,
      amount: mxn(2000),
      fee: { amount: mxn(30), categoryId: CATEGORIES.fees },
    });

    expect(draft).toEqual({
      kind: 'transfer',
      postings: [
        posting(accountRef(ACCOUNTS.bbva), mxn(-2030)),
        posting(accountRef(ACCOUNTS.cash), mxn(2000)),
        posting(categoryRef(CATEGORIES.fees), mxn(30), 'fee'),
      ],
      fxRate: null,
    });
  });

  test('S8 USD salary: Wise +3,500 · Salary −3,500 (USD)', () => {
    const draft = buildTransaction('income', {
      accountId: ACCOUNTS.wiseUsd,
      categoryId: CATEGORIES.salary,
      amount: usd(3500),
    });

    expect(draft).toEqual({
      kind: 'income',
      postings: [
        posting(accountRef(ACCOUNTS.wiseUsd), usd(3500)),
        posting(categoryRef(CATEGORIES.salary), usd(-3500)),
      ],
      fxRate: null,
    });
  });

  test('S9 USD → MXN: Wise −1,000 USD · FX +1,000 USD · FX −18,420 MXN · BBVA +18,420 MXN', () => {
    const draft = buildTransaction('exchange', {
      fromAccountId: ACCOUNTS.wiseUsd,
      toAccountId: ACCOUNTS.bbva,
      sent: usd(1000),
      received: mxn(18420),
    });

    expect(draft).toEqual({
      kind: 'exchange',
      postings: [
        posting(accountRef(ACCOUNTS.wiseUsd), usd(-1000)),
        posting(systemRef('fx_conversion'), usd(1000)),
        posting(systemRef('fx_conversion'), mxn(-18420)),
        posting(accountRef(ACCOUNTS.bbva), mxn(18420)),
      ],
      fxRate: { base: 'USD', quote: 'MXN', rate: '18.42' },
    });
  });
});

describe('buildTransaction: exchange fee (Flow 3 C)', () => {
  test('fee is charged in the send currency and stays out of the rate', () => {
    const draft = buildTransaction('exchange', {
      fromAccountId: ACCOUNTS.wiseUsd,
      toAccountId: ACCOUNTS.bbva,
      sent: usd(1000),
      received: mxn(18420),
      fee: { amount: usd(5), categoryId: CATEGORIES.fees },
    });

    expect(draft.postings).toEqual([
      posting(accountRef(ACCOUNTS.wiseUsd), usd(-1005)),
      posting(systemRef('fx_conversion'), usd(1000)),
      posting(systemRef('fx_conversion'), mxn(-18420)),
      posting(accountRef(ACCOUNTS.bbva), mxn(18420)),
      posting(categoryRef(CATEGORIES.fees), usd(5), 'fee'),
    ]);
    expect(draft.fxRate?.rate).toBe('18.42');
  });

  test('rejects a fee in the receive currency', () => {
    expect(() =>
      buildTransaction('exchange', {
        fromAccountId: ACCOUNTS.wiseUsd,
        toAccountId: ACCOUNTS.bbva,
        sent: usd(1000),
        received: mxn(18420),
        fee: { amount: mxn(90), categoryId: CATEGORIES.fees },
      }),
    ).toThrow(expect.objectContaining({ code: 'currency_mismatch' }));
  });
});

describe('buildTransaction: validation', () => {
  const expectDomainError = (fn: () => unknown, code: DomainError['code']) => {
    expect(fn).toThrow(DomainError);
    expect(fn).toThrow(expect.objectContaining({ code }));
  };

  test('transfer without a fee has only two postings', () => {
    const draft = buildTransaction('transfer', {
      fromAccountId: ACCOUNTS.bbva,
      toAccountId: ACCOUNTS.cash,
      amount: mxn(500),
    });
    expect(draft.postings).toHaveLength(2);
  });

  test.each([
    ['zero', mxn(0)],
    ['negative', mxn(-250)],
  ])('rejects a %s expense amount', (_label, amount) => {
    expectDomainError(
      () =>
        buildTransaction('expense', {
          accountId: ACCOUNTS.bbva,
          categoryId: CATEGORIES.food,
          amount,
        }),
      'invalid_amount',
    );
  });

  test('rejects a transfer to the same account', () => {
    expectDomainError(
      () =>
        buildTransaction('transfer', {
          fromAccountId: ACCOUNTS.bbva,
          toAccountId: ACCOUNTS.bbva,
          amount: mxn(100),
        }),
      'same_account',
    );
  });

  test('rejects a fee in a different currency than the transfer', () => {
    expectDomainError(
      () =>
        buildTransaction('transfer', {
          fromAccountId: ACCOUNTS.bbva,
          toAccountId: ACCOUNTS.cash,
          amount: mxn(100),
          fee: { amount: usd(1), categoryId: CATEGORIES.fees },
        }),
      'currency_mismatch',
    );
  });

  test('rejects an exchange between the same currency', () => {
    expectDomainError(
      () =>
        buildTransaction('exchange', {
          fromAccountId: ACCOUNTS.bbva,
          toAccountId: ACCOUNTS.cash,
          sent: mxn(100),
          received: mxn(100),
        }),
      'invalid_fx_rate',
    );
  });
});

describe('buildTransaction: card payment (S7)', () => {
  test('BBVA −32,480 · Card +32,480, kind card_payment', () => {
    const draft = buildTransaction('card_payment', {
      fromAccountId: ACCOUNTS.bbva,
      toAccountId: 'acc-card',
      amount: mxn(32480),
    });
    expect(draft.kind).toBe('card_payment');
    expect(draft.postings).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(-32480)),
      posting(accountRef('acc-card'), mxn(32480)),
    ]);
  });
});

describe('buildTransaction: asset purchase (S4, Flow 6)', () => {
  const base = {
    assetAccountId: 'acc-car',
    price: mxn(400000),
    downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(100000) },
    loan: { loanAccountId: 'acc-loan', amount: mxn(300000) },
    fees: [],
    feesCategoryId: null,
  };

  test('S4: Car +400,000 · BBVA −100,000 · Loan −300,000', () => {
    const draft = buildTransaction('asset_purchase', base);
    expect(draft.kind).toBe('asset_purchase');
    expect(draft.postings).toEqual([
      posting(accountRef('acc-car'), mxn(400000)),
      posting(accountRef(ACCOUNTS.bbva), mxn(-100000)),
      posting(accountRef('acc-loan'), mxn(-300000), 'principal'),
    ]);
  });

  test('fees: from BBVA, or added to the loan (principal 306,000)', () => {
    const draft = buildTransaction('asset_purchase', {
      ...base,
      fees: [
        { amount: mxn(6000), fromAccountId: null },
        { amount: mxn(1500), fromAccountId: ACCOUNTS.bbva },
      ],
      feesCategoryId: 'cat-fees',
    });
    expect(draft.postings.slice(3)).toEqual([
      posting(categoryRef('cat-fees'), mxn(6000), 'fee'),
      posting(accountRef('acc-loan'), mxn(-6000), 'principal'),
      posting(categoryRef('cat-fees'), mxn(1500), 'fee'),
      posting(accountRef(ACCOUNTS.bbva), mxn(-1500)),
    ]);
  });

  test('paid in full with From empty comes from Opening Balance', () => {
    const draft = buildTransaction('asset_purchase', {
      ...base,
      downPayment: { fromAccountId: null, amount: mxn(400000) },
      loan: null,
    });
    expect(draft.postings[1]).toEqual(posting(systemRef('opening_balance'), mxn(-400000)));
  });

  test('down payment + loan must equal the price', () => {
    expect(() =>
      buildTransaction('asset_purchase', {
        ...base,
        loan: { loanAccountId: 'acc-loan', amount: mxn(280000) },
      }),
    ).toThrow(expect.objectContaining({ code: 'invalid_amount' }));
  });
});

describe('buildTransaction: investments (S5, Flow 5 F)', () => {
  test('S5: Wise USD −1,800 · Brokerage +1,800', () => {
    const draft = buildTransaction('investment_buy', {
      investmentAccountId: 'acc-gbm',
      fromAccountId: ACCOUNTS.wiseUsd,
      cost: usd(1800),
      fee: null,
      feesCategoryId: null,
      revaluation: usd(0),
    });
    expect(draft.postings).toEqual([
      posting(accountRef(ACCOUNTS.wiseUsd), usd(-1800)),
      posting(accountRef('acc-gbm'), usd(1800)),
    ]);
  });

  test('from the account’s cash, with a fee and the held shares repriced', () => {
    const draft = buildTransaction('investment_buy', {
      investmentAccountId: 'acc-gbm',
      fromAccountId: null,
      cost: usd(1800),
      fee: usd(1),
      feesCategoryId: 'cat-fees',
      revaluation: usd(50),
    });
    expect(draft.postings).toEqual([
      posting(accountRef('acc-gbm'), usd(-1800)),
      posting(accountRef('acc-gbm'), usd(1800)),
      posting(categoryRef('cat-fees'), usd(1), 'fee'),
      posting(accountRef('acc-gbm'), usd(-1)),
      posting(accountRef('acc-gbm'), usd(50)),
      posting(systemRef('unrealized_gain_loss'), usd(-50)),
    ]);
  });

  test('paid from MXN: BBVA −33,000 · FX ±· Brokerage +1,800 · Fees +1; rate from both sides', () => {
    const draft = buildTransaction('investment_buy', {
      investmentAccountId: 'acc-gbm',
      fromAccountId: ACCOUNTS.bbva,
      cost: usd(1800),
      fee: usd(1),
      feesCategoryId: 'cat-fees',
      revaluation: usd(0),
      sent: mxn(33000),
    });
    expect(draft.postings).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(-33000)),
      posting(accountRef('acc-gbm'), usd(1800)),
      posting(systemRef('fx_conversion'), mxn(33000)),
      posting(systemRef('fx_conversion'), usd(-1801)),
      posting(categoryRef('cat-fees'), usd(1), 'fee'),
    ]);
    expect(draft.fxRate).toMatchObject({ base: 'MXN', quote: 'USD' });
  });

  test('sell into another account: Brokerage −800 · Wise +800, the holding repriced, fee from Wise', () => {
    const draft = buildTransaction('investment_sell', {
      investmentAccountId: 'acc-gbm',
      toAccountId: ACCOUNTS.wiseUsd,
      proceeds: usd(800),
      fee: usd(1),
      feesCategoryId: 'cat-fees',
      revaluation: usd(20),
    });
    expect(draft.kind).toBe('investment_sell');
    expect(draft.postings).toEqual([
      posting(accountRef('acc-gbm'), usd(-800)),
      posting(accountRef(ACCOUNTS.wiseUsd), usd(800)),
      posting(accountRef('acc-gbm'), usd(20)),
      posting(systemRef('unrealized_gain_loss'), usd(-20)),
      posting(categoryRef('cat-fees'), usd(1), 'fee'),
      posting(accountRef(ACCOUNTS.wiseUsd), usd(-1)),
    ]);
  });

  test('sell into the account’s cash: shares become cash; it never sells into itself by id', () => {
    const draft = buildTransaction('investment_sell', {
      investmentAccountId: 'acc-gbm',
      toAccountId: null,
      proceeds: usd(800),
      fee: null,
      feesCategoryId: null,
      revaluation: usd(0),
    });
    expect(draft.postings.map((p) => p.amount)).toEqual([usd(-800), usd(800)]);
    expect(() =>
      buildTransaction('investment_sell', {
        investmentAccountId: 'acc-gbm',
        toAccountId: 'acc-gbm',
        proceeds: usd(800),
        fee: null,
        feesCategoryId: null,
        revaluation: usd(0),
      }),
    ).toThrow(DomainError);
  });

  test('revaluation: Account +600 · Unrealized G/L −600', () => {
    expect(
      buildTransaction('revaluation', { accountId: 'acc-gbm', difference: usd(600) }).postings,
    ).toEqual([
      posting(accountRef('acc-gbm'), usd(600)),
      posting(systemRef('unrealized_gain_loss'), usd(-600)),
    ]);
  });
});

describe('buildTransaction: asset sale (Flow 5 G)', () => {
  test('sold for less: BBVA +300,000 · Car −312,540 · Unrealized G/L +12,540', () => {
    expect(
      buildTransaction('asset_sale', {
        assetAccountId: 'acc-car',
        intoAccountId: ACCOUNTS.bbva,
        value: mxn(312540),
        received: mxn(300000),
      }).postings,
    ).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(300000)),
      posting(accountRef('acc-car'), mxn(-312540)),
      posting(systemRef('unrealized_gain_loss'), mxn(12540)),
    ]);
  });

  test('closed with nothing back: Car −value · Unrealized G/L +value; money needs an account', () => {
    expect(
      buildTransaction('asset_sale', {
        assetAccountId: 'acc-car',
        intoAccountId: null,
        value: mxn(5000),
        received: mxn(0),
      }).postings,
    ).toEqual([
      posting(accountRef('acc-car'), mxn(-5000)),
      posting(systemRef('unrealized_gain_loss'), mxn(5000)),
    ]);
    expect(() =>
      buildTransaction('asset_sale', {
        assetAccountId: 'acc-car',
        intoAccountId: null,
        value: mxn(5000),
        received: mxn(100),
      }),
    ).toThrow(DomainError);
  });
});

describe('buildTransaction: money lent (Flow 5 G)', () => {
  test('lend: BBVA −20,000 · Money lent +20,000', () => {
    expect(
      buildTransaction('lending', {
        fromAccountId: ACCOUNTS.bbva,
        lentAccountId: 'acc-juan',
        amount: mxn(20000),
      }).postings,
    ).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(-20000)),
      posting(accountRef('acc-juan'), mxn(20000)),
    ]);
  });

  test('repayment 5,200 with 200 interest: BBVA +5,200 · Money lent −5,000 · Interest earned −200', () => {
    expect(
      buildTransaction('lending_repayment', {
        lentAccountId: 'acc-juan',
        intoAccountId: ACCOUNTS.bbva,
        principal: mxn(5000),
        interest: mxn(200),
        interestCategoryId: 'cat-interest-earned',
      }).postings,
    ).toEqual([
      posting(accountRef(ACCOUNTS.bbva), mxn(5200)),
      posting(accountRef('acc-juan'), mxn(-5000)),
      posting(categoryRef('cat-interest-earned'), mxn(-200), 'interest'),
    ]);
  });
});
