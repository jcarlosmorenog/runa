import { DomainError } from '@/domain/errors';
import {
  assertTrade,
  holdingValue,
  holdingsOf,
  parsePositiveDecimal,
  parseSymbol,
  realizedGain,
  revaluationOf,
  tradeRevaluation,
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
import { changeCurrency } from '../accounts/manage-accounts';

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

/** Flow 5 H · Edit investment: name, institution, color. Holdings and value change by trades. */
export type InvestmentEdit = {
  readonly name: string;
  readonly institution: string | null;
  readonly currency: CurrencyCode;
  readonly color: string;
};

/** Flow 5 H: how it's tracked stays; the currency locks once there are entries besides the opening. */
export async function updateInvestment(
  deps: InvestmentDeps,
  id: string,
  edit: InvestmentEdit,
): Promise<void> {
  const account = await deps.accounts.getAccount(id);
  if (!account?.investmentTerms) throw new DomainError('unknown_account', `No investment ${id}`);
  await assertNameFree(deps.accounts, edit.name, id);
  await changeCurrency(deps, account, edit.currency);
  await deps.accounts.saveAccount({
    ...account,
    name: edit.name.trim(),
    institution: edit.institution?.trim() || null,
    currency: edit.currency,
    color: edit.color,
  });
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
  /** A payer in another currency: what left it (Flow 3 C You send). */
  readonly sent?: Money | null;
  readonly occurredOn: LocalDate;
};

/** Cash, a bank or another investment, open: the accounts a buy or sell can move money with. */
async function counterpart(deps: Pick<InvestmentDeps, 'accounts'>, id: string) {
  const other = await deps.accounts.getAccount(id);
  if (
    !other ||
    other.archived ||
    !(other.type === 'cash' || other.type === 'bank' || other.type === 'investment')
  ) {
    throw new DomainError('unknown_account', 'Use cash, a bank or another investment');
  }
  return other;
}

/**
 * Flow 5 F · Buy (S5): Wise −1,800 · Brokerage +1,800 and NVDA +10 at 180. Not spending; a fee
 * is (Fees). The shares already held move to the buy price through Unrealized G/L. A payer in
 * another currency sends `sent`; the rate is derived (Flow 3 C).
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
  const from = input.fromAccountId ? await counterpart(deps, input.fromAccountId) : null;
  const foreign = !!from && from.currency !== account.currency;
  if (foreign && input.sent?.currency !== from.currency) {
    throw new DomainError('currency_mismatch', `How much left ${from.name}, in ${from.currency}`);
  }
  const { holdings } = await positions(deps, account.id, account.currency);
  const cost = roundToMinor(new Dec(input.quantity).times(input.price), account.currency);
  const fees = input.fee?.amountMinor ? await deps.categories.getBuiltInCategory('fees') : null;
  const draft = buildTransaction('investment_buy', {
    investmentAccountId: account.id,
    fromAccountId: from?.id ?? null,
    cost,
    fee: input.fee,
    feesCategoryId: fees?.id ?? null,
    revaluation: tradeRevaluation(
      holdings,
      { symbol, quantity: input.quantity, price: input.price, amountMinor: cost.amountMinor },
      account.currency,
    ),
    sent: foreign ? input.sent : null,
  });
  return save(deps, input.id, draft, input.occurredOn, {
    trades: [{ symbol, quantity: input.quantity, price: input.price, costMinor: cost.amountMinor }],
    prices: [],
  });
}

export type SellInput = {
  readonly id: string;
  readonly accountId: string;
  readonly symbol: string;
  readonly quantity: string;
  readonly price: string;
  readonly fee: Money | null;
  /** null = the proceeds stay as cash in the account. */
  readonly toAccountId: string | null;
  readonly occurredOn: LocalDate;
};

/**
 * Flow 5 F · Sell: the holding at the sale price, the proceeds into the account's cash or another
 * account (same currency), the units out at the average cost. Not income, never in Net balance;
 * returns the realized gain (proceeds − average cost) for the toast.
 */
export async function sellHolding(
  deps: InvestmentDeps,
  input: SellInput,
): Promise<{ transaction: Transaction; realizedGain: Money }> {
  const account = await investmentAccount(deps, input.accountId);
  assertTrade(input.quantity, input.price);
  if (input.occurredOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'A sale is for today or an earlier day');
  }
  const to = input.toAccountId ? await counterpart(deps, input.toAccountId) : null;
  if (to && to.currency !== account.currency) {
    throw new DomainError('currency_mismatch', `Receive in ${account.currency}`);
  }
  const { holdings } = await positions(deps, account.id, account.currency);
  const held = holdings.find((h) => h.symbol === input.symbol);
  if (!held) throw new DomainError('invalid_amount', `No ${input.symbol} to sell`);
  if (new Dec(input.quantity).greaterThan(held.quantity)) {
    throw new DomainError('invalid_amount', `At most ${held.quantity}`);
  }
  const proceeds = roundToMinor(new Dec(input.quantity).times(input.price), account.currency);
  const sold = new Dec(input.quantity).negated().toString();
  const fees = input.fee?.amountMinor ? await deps.categories.getBuiltInCategory('fees') : null;
  const draft = buildTransaction('investment_sell', {
    investmentAccountId: account.id,
    toAccountId: to?.id ?? null,
    proceeds,
    fee: input.fee,
    feesCategoryId: fees?.id ?? null,
    revaluation: tradeRevaluation(
      holdings,
      {
        symbol: held.symbol,
        quantity: sold,
        price: input.price,
        amountMinor: -proceeds.amountMinor,
      },
      account.currency,
    ),
  });
  const transaction = await save(deps, input.id, draft, input.occurredOn, {
    trades: [
      { symbol: held.symbol, quantity: sold, price: input.price, costMinor: proceeds.amountMinor },
    ],
    prices: [],
  });
  return { transaction, realizedGain: realizedGain(held, input.quantity, proceeds) };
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
