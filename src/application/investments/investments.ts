import { DomainError } from '@/domain/errors';
import {
  assertTrade,
  holdingValue,
  holdingsOf,
  parsePositiveDecimal,
  parseSymbol,
  revaluationOf,
} from '@/domain/finance';
import { type Transaction, type TransactionDraft, buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, money, roundToMinor } from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  LocalCalendar,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';

export type InvestmentDeps = {
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  calendar: LocalCalendar;
};

/** Flow 5 B · an existing position: symbol, quantity, average cost and current price. */
export type HoldingDraft = {
  readonly symbol: string;
  readonly quantity: string;
  readonly averageCost: string;
  readonly price: string;
};

/** Flow 5 B · Investment: holdings (+ cash) or one total value. Ids fixed up front. */
export type InvestmentDraft = {
  readonly id: string;
  readonly openingId: string;
  readonly name: string;
  readonly institution: string | null;
  readonly currency: CurrencyCode;
  readonly trackBy: 'holdings' | 'total';
  readonly holdings: readonly HoldingDraft[];
  /** Holdings: cash in the account; total: the whole value. */
  readonly cash: Money;
  readonly color: string;
};

const COUNTED = new Set(['cleared', 'pending']);

async function investmentAccount(deps: Pick<InvestmentDeps, 'accounts'>, id: string) {
  const account = await deps.accounts.getAccount(id);
  if (!account || account.archived || !account.investmentTerms) {
    throw new DomainError('unknown_account', `No investment account ${id}`);
  }
  return account;
}

/** The account's posted balance and its posted transactions. */
async function positions(
  deps: Pick<InvestmentDeps, 'transactions'>,
  accountId: string,
  currency: CurrencyCode,
) {
  const txs = (await deps.transactions.accountTransactions(accountId)).filter((t) =>
    COUNTED.has(t.status),
  );
  let minor = 0;
  for (const t of txs) {
    for (const p of t.postings) {
      if (p.ref.type === 'account' && p.ref.id === accountId) minor += p.amount.amountMinor;
    }
  }
  return { balance: money(minor, currency), holdings: holdingsOf(txs) };
}

function save(
  deps: InvestmentDeps,
  id: string,
  draft: TransactionDraft,
  occurredOn: LocalDate,
  investment: Transaction['investment'],
): Promise<Transaction> {
  return deps.transactions.saveTransaction({
    ...draft,
    id,
    seq: null,
    occurredOn,
    occurredAt: deps.calendar.atCurrentTime(occurredOn),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
    investment,
  });
}

/**
 * Flow 5 B · Investment: the account at today's value (opening balance, never income). With
 * holdings, each position is recorded at its average cost and current price; the rest is cash.
 */
export async function createInvestment(
  deps: InvestmentDeps,
  draft: InvestmentDraft,
): Promise<void> {
  await assertNameFree(deps.accounts, draft.name);
  const trades =
    draft.trackBy === 'total'
      ? []
      : draft.holdings.map((h) => {
          const symbol = parseSymbol(h.symbol);
          const quantity = parsePositiveDecimal(h.quantity);
          const price = parsePositiveDecimal(h.price);
          const averageCost = parsePositiveDecimal(h.averageCost);
          if (!symbol || !quantity || !price || !averageCost) {
            throw new DomainError(
              'invalid_amount',
              'A holding needs a symbol, quantity, cost and price',
            );
          }
          return {
            symbol,
            quantity,
            price,
            costMinor: roundToMinor(new Dec(quantity).times(averageCost), draft.currency)
              .amountMinor,
          };
        });
  if (new Set(trades.map((t) => t.symbol)).size !== trades.length) {
    throw new DomainError('invalid_amount', 'Each symbol once');
  }
  const value =
    draft.cash.amountMinor +
    trades.reduce((sum, t) => sum + holdingValue(t, draft.currency).amountMinor, 0);
  const all = await deps.accounts.listAccounts({ includeArchived: true });
  await deps.accounts.saveAccount({
    id: draft.id,
    name: draft.name.trim(),
    type: 'investment',
    currency: draft.currency,
    institution: draft.institution?.trim() || null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: { trackBy: draft.trackBy },
    assetTerms: null,
    icon: 'chart-line',
    color: draft.color,
    archived: false,
    sortOrder: all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0),
  });
  if (value === 0) return;
  const today = deps.calendar.today();
  await save(
    deps,
    draft.openingId,
    buildTransaction('opening_balance', {
      accountId: draft.id,
      balance: money(value, draft.currency),
    }),
    today,
    trades.length ? { trades, prices: [] } : null,
  );
}

export type BuyInput = {
  readonly id: string;
  readonly accountId: string;
  readonly symbol: string;
  readonly quantity: string;
  readonly price: string;
  readonly fee: Money | null;
  /** null = the account's own cash. */
  readonly fromAccountId: string | null;
  readonly occurredOn: LocalDate;
};

/**
 * Flow 5 F · Buy (S5): Wise −1,800 · Brokerage +1,800 and NVDA +10 at 180. Not spending; a fee
 * is (Fees). The shares already held move to the buy price through Unrealized G/L.
 */
export async function buyHolding(deps: InvestmentDeps, input: BuyInput): Promise<Transaction> {
  const account = await investmentAccount(deps, input.accountId);
  if (account.investmentTerms!.trackBy !== 'holdings') {
    throw new DomainError('invalid_amount', 'This account tracks a total value only');
  }
  const symbol = parseSymbol(input.symbol);
  if (!symbol) throw new DomainError('invalid_amount', 'A symbol like NVDA');
  assertTrade(input.quantity, input.price);
  if (input.occurredOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'A buy is for today or an earlier day');
  }
  if (input.fromAccountId) {
    const from = await deps.accounts.getAccount(input.fromAccountId);
    if (!from || from.archived || from.type === 'credit_card' || from.type === 'loan') {
      throw new DomainError('unknown_account', 'Pay from cash, a bank or another investment');
    }
    if (from.currency !== account.currency) {
      throw new DomainError('currency_mismatch', `Pay in ${account.currency}`);
    }
  }
  const { holdings } = await positions(deps, account.id, account.currency);
  const cost = roundToMinor(new Dec(input.quantity).times(input.price), account.currency);
  const fees = input.fee?.amountMinor ? await deps.categories.getBuiltInCategory('fees') : null;
  const draft = buildTransaction('investment_buy', {
    investmentAccountId: account.id,
    fromAccountId: input.fromAccountId,
    cost,
    fee: input.fee,
    feesCategoryId: fees?.id ?? null,
    revaluation: revaluationOf(holdings, [{ symbol, price: input.price }], account.currency),
  });
  return save(deps, input.id, draft, input.occurredOn, {
    trades: [{ symbol, quantity: input.quantity, price: input.price, costMinor: cost.amountMinor }],
    prices: [],
  });
}

export type RevalueInput = {
  readonly id: string;
  readonly accountId: string;
  readonly occurredOn: LocalDate;
  /** Holdings: the new price per symbol. */
  readonly prices: readonly { symbol: string; price: string }[];
  /** Total value only: the new value. */
  readonly total: Money | null;
};

/**
 * Flow 5 F · Revalue: Account ±Δ · Unrealized G/L ∓Δ, never in Net balance. null when the value
 * doesn't change.
 */
export async function revalueInvestment(
  deps: InvestmentDeps,
  input: RevalueInput,
): Promise<Transaction | null> {
  const account = await investmentAccount(deps, input.accountId);
  if (input.occurredOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'A revaluation is for today or an earlier day');
  }
  const { balance, holdings } = await positions(deps, account.id, account.currency);
  for (const p of input.prices) assertTrade('1', p.price);
  const difference =
    account.investmentTerms!.trackBy === 'total'
      ? money(
          (input.total?.amountMinor ?? balance.amountMinor) - balance.amountMinor,
          account.currency,
        )
      : revaluationOf(holdings, input.prices, account.currency);
  if (difference.amountMinor === 0) return null;
  return save(
    deps,
    input.id,
    buildTransaction('revaluation', { accountId: account.id, difference }),
    input.occurredOn,
    { trades: [], prices: input.prices },
  );
}
