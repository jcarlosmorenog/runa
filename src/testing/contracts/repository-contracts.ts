import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  FxRateReader,
  FxRateWriter,
  ScheduleReader,
  ScheduleWriter,
  SettingsReader,
  SettingsWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import { buildTransaction } from '@/domain/ledger';
import { localDate } from '@/domain/time';

import {
  ACCOUNTS,
  CATEGORIES,
  MXN,
  USD,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aCategory,
  aTransaction,
  anAccount,
  mxn,
  usd,
} from '../fixtures';

export type Repositories = {
  rates: FxRateReader & FxRateWriter;
  schedules: ScheduleReader & ScheduleWriter;
  settings: SettingsReader & SettingsWriter;
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader & CategoryWriter;
  transactions: TransactionReader & TransactionWriter;
};

/**
 * The behavior every repository adapter must share with its in-memory fake (Build plan §3, L).
 * Run once per implementation: `describeRepositoryContracts('SQLite', () => …)`.
 */
export function describeRepositoryContracts(name: string, create: () => Repositories) {
  let repos: Repositories;
  beforeEach(() => {
    repos = create();
  });

  describe(`${name} · AccountReader/AccountWriter`, () => {
    test('saves and reads back an account', async () => {
      await repos.accounts.saveAccount(anAccount());
      expect(await repos.accounts.getAccount(ACCOUNTS.bbva)).toEqual(anAccount());
    });

    test('updates an account in place', async () => {
      await repos.accounts.saveAccount(anAccount());
      await repos.accounts.saveAccount(anAccount({ name: 'BBVA Nómina', color: 'teal' }));
      expect(await repos.accounts.getAccount(ACCOUNTS.bbva)).toEqual(
        anAccount({ name: 'BBVA Nómina', color: 'teal' }),
      );
      expect(await repos.accounts.listAccounts()).toHaveLength(1);
    });

    test('lists by sort order and hides archived unless asked', async () => {
      const [bbva, cash, wise] = SCENARIO_ACCOUNTS as [any, any, any];
      await repos.accounts.saveAccount({ ...wise, sortOrder: 0 });
      await repos.accounts.saveAccount({ ...bbva, sortOrder: 1 });
      await repos.accounts.saveAccount({ ...cash, sortOrder: 2, archived: true });

      expect((await repos.accounts.listAccounts()).map((a) => a.id)).toEqual([wise.id, bbva.id]);
      expect(
        (await repos.accounts.listAccounts({ includeArchived: true })).map((a) => a.id),
      ).toEqual([wise.id, bbva.id, cash.id]);
    });

    test('returns null for an unknown id', async () => {
      expect(await repos.accounts.getAccount('nope')).toBeNull();
    });

    test('deletes an account', async () => {
      await repos.accounts.saveAccount(anAccount());
      await repos.accounts.deleteAccount(ACCOUNTS.bbva);
      await repos.accounts.deleteAccount('nope');
      expect(await repos.accounts.getAccount(ACCOUNTS.bbva)).toBeNull();
      expect(await repos.accounts.listAccounts({ includeArchived: true })).toEqual([]);
    });

    test('keeps a card’s terms with the account, and drops them when cleared', async () => {
      const card = anAccount({
        id: 'acc-card',
        type: 'credit_card',
        institution: 'BBVA',
        cardTerms: {
          creditLimit: mxn(80000),
          statementDay: 30,
          dueDay: 17,
          last4: '4471',
          statementOverride: mxn(9320),
          statementOverrideFor: null,
        },
      });
      await repos.accounts.saveAccount(card);
      expect(await repos.accounts.getAccount('acc-card')).toEqual(card);
      expect(await repos.accounts.listAccounts()).toEqual([card]);

      await repos.accounts.saveAccount({ ...card, cardTerms: null });
      expect((await repos.accounts.getAccount('acc-card'))?.cardTerms).toBeNull();
    });

    test('keeps a loan’s terms with the account', async () => {
      await repos.accounts.saveAccount(anAccount());
      const loan = anAccount({
        id: 'acc-loan',
        name: 'Crédito Auto',
        type: 'loan',
        loanTerms: {
          annualRate: '0.125',
          vatRate: '0.16',
          totalPayments: 60,
          paymentsBefore: 24,
          payment: mxn('7058.48'),
          payFromAccountId: ACCOUNTS.bbva,
        },
      });
      await repos.accounts.saveAccount(loan);
      expect(await repos.accounts.getAccount('acc-loan')).toEqual(loan);
    });

    test('keeps an asset’s terms with the account, linked to its loan', async () => {
      const loan = anAccount({ id: 'acc-loan', name: 'Crédito Mazda', type: 'loan' });
      await repos.accounts.saveAccount(loan);
      const car = anAccount({
        id: 'acc-car',
        name: 'Mazda CX-5',
        type: 'asset',
        assetTerms: {
          kind: 'vehicle',
          purchasePrice: mxn(400000),
          acquiredOn: localDate('2026-10-19'),
          linkedLoanId: 'acc-loan',
          lending: null,
        },
      });
      await repos.accounts.saveAccount(car);
      expect(await repos.accounts.getAccount('acc-car')).toEqual(car);
    });

    test('keeps money lent: borrower, yearly rate, expected repayment', async () => {
      const juan = anAccount({
        id: 'acc-juan',
        name: 'Préstamo Juan',
        type: 'asset',
        assetTerms: {
          kind: 'lending',
          purchasePrice: null,
          acquiredOn: null,
          linkedLoanId: null,
          lending: {
            borrower: 'Juan',
            annualRate: '0.1',
            expectedRepaymentOn: localDate('2027-06-30'),
          },
        },
      });
      await repos.accounts.saveAccount(juan);
      expect(await repos.accounts.getAccount('acc-juan')).toEqual(juan);
    });

    test('keeps how an investment is tracked', async () => {
      const gbm = anAccount({
        id: 'acc-gbm',
        name: 'GBM',
        type: 'investment',
        investmentTerms: { trackBy: 'total' },
      });
      await repos.accounts.saveAccount(gbm);
      expect(await repos.accounts.getAccount('acc-gbm')).toEqual(gbm);
    });
  });

  describe(`${name} · ScheduleReader/ScheduleWriter`, () => {
    const rent = {
      id: 'sch-rent',
      recurrence: { frequency: 'monthly' as const },
      startOn: '2026-10-15' as never,
      end: { kind: 'after' as const, times: 12 },
      amountVaries: false,
      template: {
        change: {
          kind: 'expense' as const,
          accountId: ACCOUNTS.bbva,
          categoryId: CATEGORIES.food,
          amount: mxn(18000),
        },
        description: 'Rent',
      },
      nextIndex: 12,
      loanAccountId: null,
    };

    test('saves and reads back a series; updates it in place', async () => {
      await repos.accounts.saveAccount(anAccount());
      await repos.schedules.saveSchedule(rent);
      expect(await repos.schedules.getSchedule('sch-rent')).toEqual(rent);
      const custom = {
        ...rent,
        recurrence: { frequency: 'custom' as const, every: 2, unit: 'months' as const },
        end: { kind: 'on' as const, date: '2027-12-31' as never },
        amountVaries: true,
        nextIndex: null,
      };
      await repos.schedules.saveSchedule(custom);
      expect(await repos.schedules.getSchedule('sch-rent')).toEqual(custom);
      expect(await repos.schedules.listSchedules()).toHaveLength(1);
      expect(await repos.schedules.getSchedule('nope')).toBeNull();
    });

    test('a deleted series is gone', async () => {
      await repos.accounts.saveAccount(anAccount());
      await repos.schedules.saveSchedule(rent);
      await repos.schedules.deleteSchedule('sch-rent');
      expect(await repos.schedules.getSchedule('sch-rent')).toBeNull();
      expect(await repos.schedules.listSchedules()).toEqual([]);
    });
  });

  describe(`${name} · SettingsReader/SettingsWriter`, () => {
    test('saves, replaces and removes a setting', async () => {
      expect(await repos.settings.getSetting('baseCurrency')).toBeNull();
      await repos.settings.saveSetting('baseCurrency', MXN);
      await repos.settings.saveSetting('baseCurrency', USD);
      expect(await repos.settings.getSetting('baseCurrency')).toBe(USD);
      await repos.settings.saveSetting('baseCurrency', null);
      expect(await repos.settings.getSetting('baseCurrency')).toBeNull();
    });

    test('stores structured values and tells watchers about changes', async () => {
      const seen: unknown[] = [];
      const stop = repos.settings.setting('setupCompletedAt').observe((v) => seen.push(v));
      await repos.settings.saveSetting('setupCompletedAt', 1_700_000_000_000);
      const progress = {
        step: 'categories' as const,
        baseCurrency: MXN,
        skip: ['clothes'],
        accounts: [],
      };
      await repos.settings.saveSetting('setupProgress', progress);
      await new Promise((resolve) => setImmediate(resolve));
      stop();
      expect(seen).toContain(1_700_000_000_000);
      expect(await repos.settings.getSetting('setupProgress')).toEqual(progress);
    });
  });

  describe(`${name} · CategoryReader/CategoryWriter`, () => {
    test('saves and reads back a category', async () => {
      await repos.categories.saveCategory(aCategory());
      expect(await repos.categories.getCategory(CATEGORIES.food)).toEqual(aCategory());
    });

    test('lists by type and sort order, hiding hidden ones unless asked', async () => {
      await repos.categories.saveCategory(aCategory({ id: 'c-b', name: 'B', sortOrder: 2 }));
      await repos.categories.saveCategory(aCategory({ id: 'c-a', name: 'A', sortOrder: 1 }));
      await repos.categories.saveCategory(aCategory({ id: 'c-h', name: 'H', hidden: true }));
      await repos.categories.saveCategory(aCategory({ id: 'c-i', name: 'Salary', type: 'income' }));

      const expenses = await repos.categories.listCategories({ type: 'expense' });
      expect(expenses.map((c) => c.id)).toEqual(['c-a', 'c-b']);
      const withHidden = await repos.categories.listCategories({
        type: 'expense',
        includeHidden: true,
      });
      expect(withHidden.map((c) => c.id)).toEqual(['c-h', 'c-a', 'c-b']);
      expect(await repos.categories.listCategories()).toHaveLength(3);
    });

    test('finds by name ignoring case and surrounding spaces', async () => {
      await repos.categories.saveCategory(aCategory({ name: 'Comisión' }));
      expect((await repos.categories.findCategoryByName('  COMISIÓN '))?.id).toBe(CATEGORIES.food);
      expect(await repos.categories.findCategoryByName('Comision')).toBeNull();
    });

    test('rejects a duplicate name across types (R9)', async () => {
      await repos.categories.saveCategory(aCategory({ name: 'Food' }));
      await expect(
        repos.categories.saveCategory(aCategory({ id: 'other', name: 'food', type: 'income' })),
      ).rejects.toMatchObject({ code: 'duplicate_name' });
    });

    test('allows renaming a category to a different case of its own name', async () => {
      await repos.categories.saveCategory(aCategory({ name: 'Food' }));
      await repos.categories.saveCategory(aCategory({ name: 'FOOD' }));
      expect((await repos.categories.getCategory(CATEGORIES.food))?.name).toBe('FOOD');
    });

    test('looks up built-in categories by key', async () => {
      for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
      expect((await repos.categories.getBuiltInCategory('fees'))?.id).toBe(CATEGORIES.fees);
      expect((await repos.categories.getBuiltInCategory('interest'))?.id).toBe(CATEGORIES.interest);
      expect(await repos.categories.getBuiltInCategory('balance_adjustment')).toBeNull();
    });

    test('supports one level of subcategories', async () => {
      await repos.categories.saveCategory(aCategory({ id: 'groceries', name: 'Groceries' }));
      await repos.categories.saveCategory(
        aCategory({ id: 'super', name: 'Supermarket', parentId: 'groceries' }),
      );
      expect((await repos.categories.getCategory('super'))?.parentId).toBe('groceries');
    });

    test('delete hides it everywhere and frees the name; restore brings it back', async () => {
      await repos.categories.saveCategory(aCategory());
      await repos.categories.deleteCategory(CATEGORIES.food);
      expect(await repos.categories.getCategory(CATEGORIES.food)).toBeNull();
      expect(await repos.categories.listCategories({ includeHidden: true })).toEqual([]);
      expect(await repos.categories.findCategoryByName('Food')).toBeNull();

      await repos.categories.restoreCategory(CATEGORIES.food);
      expect(await repos.categories.getCategory(CATEGORIES.food)).toEqual(aCategory());
    });

    test('restore fails if the name was taken meanwhile', async () => {
      await repos.categories.saveCategory(aCategory());
      await repos.categories.deleteCategory(CATEGORIES.food);
      await repos.categories.saveCategory(aCategory({ id: 'food-2' }));
      await expect(repos.categories.restoreCategory(CATEGORIES.food)).rejects.toMatchObject({
        code: 'duplicate_name',
      });
    });
  });

  describe(`${name} · TransactionReader/TransactionWriter`, () => {
    beforeEach(async () => {
      for (const account of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(account);
      for (const category of SCENARIO_CATEGORIES) await repos.categories.saveCategory(category);
    });

    const s6 = () =>
      buildTransaction('transfer', {
        fromAccountId: ACCOUNTS.bbva,
        toAccountId: ACCOUNTS.cash,
        amount: mxn(2000),
        fee: { amount: mxn(30), categoryId: CATEGORIES.fees },
      });

    test('lists an account’s live transactions, oldest first', async () => {
      const first = await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't-1' }));
      await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't-2', occurredAt: first.occurredAt + 1000 }),
      );
      await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't-3' }));
      await repos.transactions.deleteTransaction('t-3');
      expect(
        (await repos.transactions.accountTransactions(ACCOUNTS.cash)).map((t) => t.id),
      ).toEqual(['t-1', 't-2']);
      expect(await repos.transactions.accountTransactions(ACCOUNTS.wiseUsd)).toEqual([]);
      expect((await repos.transactions.allTransactions()).map((t) => t.id)).toEqual(['t-1', 't-2']);
    });

    test('keeps an investment’s trades and prices with the transaction', async () => {
      const buy = buildTransaction('investment_buy', {
        investmentAccountId: ACCOUNTS.wiseUsd,
        fromAccountId: null,
        cost: usd(1800),
        fee: null,
        feesCategoryId: null,
        revaluation: usd(0),
      });
      const investment = {
        trades: [{ symbol: 'NVDA', quantity: '10', price: '180', costMinor: 180000 }],
        prices: [{ symbol: 'VOO', price: '512.25' }],
      };
      await repos.transactions.saveTransaction(aTransaction(buy, { id: 't-buy', investment }));
      expect((await repos.transactions.getTransaction('t-buy'))?.investment).toEqual(investment);
    });

    test('lists a series’ live occurrences, oldest first', async () => {
      await repos.schedules.saveSchedule({
        id: 'sch-1',
        recurrence: { frequency: 'monthly' },
        startOn: localDate('2026-10-05'),
        end: { kind: 'never' },
        amountVaries: false,
        template: {
          change: {
            kind: 'expense',
            accountId: ACCOUNTS.cash,
            categoryId: CATEGORIES.fees,
            amount: mxn(100),
          },
          description: '',
        },
        nextIndex: null,
        loanAccountId: null,
      });
      const first = await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't-2', scheduleId: 'sch-1', occurredAt: Date.UTC(2026, 10, 5) }),
      );
      await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't-1', scheduleId: 'sch-1' }),
      );
      await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't-3', scheduleId: 'sch-1' }),
      );
      await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't-4' }));
      await repos.transactions.deleteTransaction('t-3');
      expect((await repos.transactions.seriesTransactions('sch-1')).map((t) => t.id)).toEqual([
        't-1',
        first.id,
      ]);
    });

    test('saves and reads back S6 with postings in order', async () => {
      const saved = await repos.transactions.saveTransaction(
        aTransaction(s6(), { description: 'ATM' }),
      );
      expect(await repos.transactions.getTransaction(saved.id)).toEqual(saved);
      expect(saved.postings).toEqual(s6().postings);
    });

    test('keeps the S9 exchange rate', async () => {
      const draft = buildTransaction('exchange', {
        fromAccountId: ACCOUNTS.wiseUsd,
        toAccountId: ACCOUNTS.bbva,
        sent: usd(1000),
        received: mxn(18420),
      });
      const saved = await repos.transactions.saveTransaction(aTransaction(draft));
      const read = await repos.transactions.getTransaction(saved.id);
      expect(read?.fxRate).toEqual({ base: 'USD', quote: 'MXN', rate: '18.42' });
      expect(read?.postings).toEqual(draft.postings);
    });

    test('assigns increasing seq numbers and keeps them on update', async () => {
      const first = await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't1' }));
      const second = await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't2' }));
      expect(second.seq).toBe((first.seq ?? 0) + 1);

      const updated = await repos.transactions.saveTransaction({ ...first, seq: null });
      expect(updated.seq).toBe(first.seq);
    });

    test('replaces all postings on update', async () => {
      const saved = await repos.transactions.saveTransaction(aTransaction(s6()));
      const noFee = buildTransaction('transfer', {
        fromAccountId: ACCOUNTS.bbva,
        toAccountId: ACCOUNTS.cash,
        amount: mxn(2000),
      });
      await repos.transactions.saveTransaction({ ...saved, postings: noFee.postings });
      expect((await repos.transactions.getTransaction(saved.id))?.postings).toEqual(noFee.postings);
    });

    test('rejects unbalanced postings', async () => {
      const [from, to] = s6().postings as [any, any];
      await expect(
        repos.transactions.saveTransaction(aTransaction({ ...s6(), postings: [from, to] })),
      ).rejects.toMatchObject({ code: 'unbalanced' });
    });

    test('returns null for an unknown id', async () => {
      expect(await repos.transactions.getTransaction('nope')).toBeNull();
    });

    test('delete hides it; restore brings it back with the same seq', async () => {
      const saved = await repos.transactions.saveTransaction(aTransaction(s6()));
      await repos.transactions.deleteTransaction(saved.id);
      expect(await repos.transactions.getTransaction(saved.id)).toBeNull();

      await repos.transactions.restoreTransaction(saved.id);
      expect(await repos.transactions.getTransaction(saved.id)).toEqual(saved);
    });

    test('counts category uses in postings and movement labels', async () => {
      const expense = buildTransaction('expense', {
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.food,
        amount: mxn(250),
      });
      await repos.transactions.saveTransaction(aTransaction(expense, { id: 't1' }));
      await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't2', labelCategoryId: CATEGORIES.food }),
      );
      await repos.transactions.saveTransaction(aTransaction(s6(), { id: 't3' }));
      expect(await repos.transactions.countCategoryUses([CATEGORIES.food])).toBe(2);
      expect(await repos.transactions.countCategoryUses([CATEGORIES.fees])).toBe(2);
      await repos.transactions.deleteTransaction('t1');
      expect(await repos.transactions.countCategoryUses([CATEGORIES.food])).toBe(1);
    });

    test('reassign moves postings and labels; restoring the moves undoes it', async () => {
      const expense = buildTransaction('expense', {
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.food,
        amount: mxn(250),
      });
      const t1 = await repos.transactions.saveTransaction(aTransaction(expense, { id: 't1' }));
      const t2 = await repos.transactions.saveTransaction(
        aTransaction(s6(), { id: 't2', labelCategoryId: CATEGORIES.food }),
      );

      const moves = await repos.transactions.reassignCategories(
        [CATEGORIES.food],
        CATEGORIES.salary,
      );
      expect(moves.postings).toEqual([
        { transactionId: 't1', line: 1, categoryId: CATEGORIES.food },
      ]);
      expect(moves.labels).toEqual([{ transactionId: 't2', categoryId: CATEGORIES.food }]);
      expect((await repos.transactions.getTransaction('t1'))?.postings[1]?.ref).toEqual({
        type: 'category',
        id: CATEGORIES.salary,
      });
      expect((await repos.transactions.getTransaction('t2'))?.labelCategoryId).toBe(
        CATEGORIES.salary,
      );

      await repos.transactions.restoreCategoryMoves(moves);
      expect(await repos.transactions.getTransaction('t1')).toEqual(t1);
      expect(await repos.transactions.getTransaction('t2')).toEqual(t2);
    });

    test('delete and restore ignore unknown ids', async () => {
      await expect(repos.transactions.deleteTransaction('nope')).resolves.toBeUndefined();
      await expect(repos.transactions.restoreTransaction('nope')).resolves.toBeUndefined();
    });
  });

  describe(`${name} · FxRateReader/FxRateWriter`, () => {
    const rate = (date: string, source: 'banxico' | 'manual', value: string) => ({
      date: localDate(date),
      base: USD,
      quote: MXN,
      rate: value,
      source,
    });

    test('keeps a manual rate beside Banxico for the same day, newest day first', async () => {
      await repos.rates.saveRate(rate('2026-10-13', 'banxico', '18.10'));
      await repos.rates.saveRate(rate('2026-10-14', 'banxico', '18.55'));
      await repos.rates.saveRate(rate('2026-10-14', 'manual', '18.40'));
      expect(await repos.rates.listRates()).toEqual([
        rate('2026-10-14', 'manual', '18.40'),
        rate('2026-10-14', 'banxico', '18.55'),
        rate('2026-10-13', 'banxico', '18.10'),
      ]);
    });

    test('saving the same day, pair and source replaces it; delete removes only that one', async () => {
      await repos.rates.saveRate(rate('2026-10-14', 'manual', '18.40'));
      await repos.rates.saveRate(rate('2026-10-14', 'manual', '18.45'));
      await repos.rates.saveRate(rate('2026-10-14', 'banxico', '18.55'));
      expect(await repos.rates.listRates()).toHaveLength(2);
      await repos.rates.deleteRate(rate('2026-10-14', 'manual', '0'));
      expect(await repos.rates.listRates()).toEqual([rate('2026-10-14', 'banxico', '18.55')]);
    });
  });
}
