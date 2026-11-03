import type { Account } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import type { CurrencyCode, Money } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  LocalCalendar,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';
import { changeCurrency } from '../accounts/manage-accounts';
import type { AssetDraft } from './manage-assets';
import { ASSET_KIND_ICON } from './record-asset-purchase';

export type EditAssetDeps = {
  accounts: AccountReader & AccountWriter;
  transactions: TransactionReader & TransactionWriter;
  calendar: LocalCalendar;
};

/** Flow 5 H · Edit asset: the form without today's value (Revalue does that). */
export type AssetEdit = {
  readonly name: string;
  readonly currency: CurrencyCode;
  readonly color: string;
} & (
  | {
      readonly kind: AssetDraft['kind'];
      readonly purchasePrice: Money | null;
      readonly acquiredOn: LocalDate | null;
    }
  | {
      readonly kind: 'lending';
      readonly borrower: string;
      readonly annualRate: string | null;
      readonly expectedRepaymentOn: LocalDate | null;
    }
);

/** The asset (archived ones too, like Edit account). */
async function assetAccount(deps: EditAssetDeps, id: string) {
  const account = await deps.accounts.getAccount(id);
  if (!account?.assetTerms) throw new DomainError('unknown_account', `No asset ${id}`);
  return { ...account, assetTerms: account.assetTerms };
}

/**
 * Flow 5 H · Edit asset: name, kind, purchase price and date, color; money lent: borrower, rate
 * and expected repayment. Money lent stays money lent (its entries are lending ones), and the
 * linked loan stays linked.
 */
export async function updateAsset(deps: EditAssetDeps, id: string, edit: AssetEdit): Promise<void> {
  const account = await assetAccount(deps, id);
  await assertNameFree(deps.accounts, edit.name, id);
  const terms = account.assetTerms;
  if ((edit.kind === 'lending') !== (terms.kind === 'lending')) {
    throw new DomainError('type_locked', 'Money lent stays money lent');
  }
  let assetTerms: Account['assetTerms'];
  if (edit.kind === 'lending') {
    const borrower = edit.borrower.trim();
    if (!borrower) throw new DomainError('invalid_amount', 'Who owes it');
    assetTerms = {
      ...terms,
      lending: {
        borrower,
        annualRate: edit.annualRate,
        expectedRepaymentOn: edit.expectedRepaymentOn,
      },
    };
  } else {
    if (edit.purchasePrice && edit.purchasePrice.currency !== edit.currency) {
      throw new DomainError('currency_mismatch', `The price is in ${edit.currency}`);
    }
    if (edit.acquiredOn && edit.acquiredOn > deps.calendar.today()) {
      throw new DomainError('invalid_date', 'Today or an earlier day');
    }
    assetTerms = {
      ...terms,
      kind: edit.kind,
      purchasePrice: edit.purchasePrice,
      acquiredOn: edit.purchasePrice ? edit.acquiredOn : null,
    };
  }
  await changeCurrency(deps, account, edit.currency);
  await deps.accounts.saveAccount({
    ...account,
    name: edit.name.trim(),
    currency: edit.currency,
    color: edit.color,
    icon: ASSET_KIND_ICON[edit.kind],
    assetTerms,
  });
}
