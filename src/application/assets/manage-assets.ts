import type { AssetKind } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { type Transaction, type TransactionDraft, buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, money } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  LedgerQueries,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';
import { ASSET_KIND_ICON } from './record-asset-purchase';

export type AssetDeps = {
  accounts: AccountReader & AccountWriter;
  transactions: TransactionWriter;
  ledger: Pick<LedgerQueries, 'asset'>;
  calendar: LocalCalendar;
};

/** Flow 5 B · Asset: what it is, what it's worth today, and (optionally) what it cost. */
export type AssetDraft = {
  readonly id: string;
  readonly openingId: string;
  readonly name: string;
  readonly kind: Exclude<AssetKind, 'lending'>;
  readonly currency: CurrencyCode;
  /** Your estimate today. */
  readonly value: Money;
  readonly acquiredOn: LocalDate | null;
  readonly purchasePrice: Money | null;
  readonly color: string;
};

function save(
  deps: AssetDeps,
  id: string,
  draft: TransactionDraft,
  occurredOn: LocalDate,
  description = '',
): Promise<Transaction> {
  return deps.transactions.saveTransaction({
    ...draft,
    id,
    seq: null,
    occurredOn,
    occurredAt: deps.calendar.atCurrentTime(occurredOn),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description,
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
}

/** The asset and its value today; open unless `archived` is allowed. */
async function assetOf(deps: AssetDeps, id: string) {
  const view = await deps.ledger.asset(id).get();
  if (!view || view.account.archived) throw new DomainError('unknown_account', `No asset ${id}`);
  return view;
}

function assertPastOrToday(deps: AssetDeps, day: LocalDate) {
  if (day > deps.calendar.today()) throw new DomainError('invalid_date', 'Today or an earlier day');
}

/** Flow 5 B · Asset: the account at your estimate (opening balance, never income). */
export async function createAsset(deps: AssetDeps, draft: AssetDraft): Promise<void> {
  await assertNameFree(deps.accounts, draft.name);
  if (draft.value.amountMinor < 0 || draft.value.currency !== draft.currency) {
    throw new DomainError('invalid_amount', `A value of 0 or more in ${draft.currency}`);
  }
  if (draft.purchasePrice && draft.purchasePrice.currency !== draft.currency) {
    throw new DomainError('currency_mismatch', `The price is in ${draft.currency}`);
  }
  const all = await deps.accounts.listAccounts({ includeArchived: true });
  await deps.accounts.saveAccount({
    id: draft.id,
    name: draft.name.trim(),
    type: 'asset',
    currency: draft.currency,
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: {
      kind: draft.kind,
      purchasePrice: draft.purchasePrice,
      acquiredOn: draft.acquiredOn,
      linkedLoanId: null,
      lending: null,
    },
    icon: ASSET_KIND_ICON[draft.kind],
    color: draft.color,
    archived: false,
    sortOrder: all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0),
  });
  if (draft.value.amountMinor === 0) return;
  await save(
    deps,
    draft.openingId,
    buildTransaction('opening_balance', { accountId: draft.id, balance: draft.value }),
    deps.calendar.today(),
  );
}

export type RevalueAssetInput = {
  readonly id: string;
  readonly accountId: string;
  /** The new estimate. */
  readonly value: Money;
  readonly occurredOn: LocalDate;
  readonly note: string;
};

/**
 * Flow 5 G · Revalue: the new estimate from that date (Asset ±Δ · Unrealized G/L ∓Δ), never in
 * Net balance. null when the value doesn't change.
 */
export async function revalueAsset(
  deps: AssetDeps,
  input: RevalueAssetInput,
): Promise<Transaction | null> {
  const view = await assetOf(deps, input.accountId);
  assertPastOrToday(deps, input.occurredOn);
  if (input.value.currency !== view.value.currency || input.value.amountMinor < 0) {
    throw new DomainError('invalid_amount', `A value of 0 or more in ${view.value.currency}`);
  }
  const difference = money(input.value.amountMinor - view.value.amountMinor, view.value.currency);
  if (difference.amountMinor === 0) return null;
  return save(
    deps,
    input.id,
    buildTransaction('revaluation', { accountId: view.account.id, difference }),
    input.occurredOn,
    input.note.trim(),
  );
}

export type SellAssetInput = {
  readonly id: string;
  readonly accountId: string;
  /** What came in; 0 = closed with nothing back. */
  readonly received: Money;
  readonly intoAccountId: string | null;
  readonly occurredOn: LocalDate;
};

/**
 * Flow 5 G · Sell / close: the money into an account, the difference recorded like a revaluation
 * (not in Net balance), and the asset archived. A linked loan stays open.
 */
export async function sellAsset(deps: AssetDeps, input: SellAssetInput): Promise<Transaction> {
  const view = await assetOf(deps, input.accountId);
  assertPastOrToday(deps, input.occurredOn);
  if (input.intoAccountId) {
    const into = await deps.accounts.getAccount(input.intoAccountId);
    if (!into || into.archived || !(into.type === 'cash' || into.type === 'bank')) {
      throw new DomainError('unknown_account', 'Into a cash or bank account');
    }
    if (into.currency !== view.value.currency) {
      throw new DomainError('currency_mismatch', `Into an account in ${view.value.currency}`);
    }
  }
  const sale = await save(
    deps,
    input.id,
    buildTransaction('asset_sale', {
      assetAccountId: view.account.id,
      intoAccountId: input.received.amountMinor > 0 ? input.intoAccountId : null,
      value: view.value,
      received: input.received,
    }),
    input.occurredOn,
  );
  await deps.accounts.saveAccount({ ...view.account, archived: true });
  return sale;
}

/** Undo of a sale: the entry goes and the asset is open again at its value. */
export async function undoAssetSale(
  deps: AssetDeps,
  sale: { id: string; accountId: string },
): Promise<void> {
  await deps.transactions.deleteTransaction(sale.id);
  const account = await deps.accounts.getAccount(sale.accountId);
  if (account) await deps.accounts.saveAccount({ ...account, archived: false });
}
