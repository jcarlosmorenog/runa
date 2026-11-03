import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/di';
import { DomainError } from '@/domain/errors';
import { money } from '@/domain/money';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AccountFormSheet, useToast } from '@/ui';

import { AssetFormSheet } from './asset-form-sheet';
import { InvestmentFormSheet } from './investment-form-sheet';

/**
 * Flow 5 H: Edit an account with its New account form, without today's balance or value (Adjust
 * balance, Revalue, Buy / Sell and Repayment do that). The currency locks once it has entries.
 */
export function EditAccountSheet() {
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useObservable(services.ledger.account(id));
  const [nameError, setNameError] = useState<string | null>(null);
  if (!detail) return null;

  const { account } = detail;
  const saved = { account, currencyLocked: detail.hasEntries };
  async function save(name: string, update: () => Promise<void>) {
    try {
      await update();
      router.back();
      toast.show({ message: t('accounts.saved') });
    } catch (error) {
      if (error instanceof DomainError && error.code === 'duplicate_name') {
        setNameError(t('accountForm.nameTaken', { name }));
        return;
      }
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
    }
  }

  if (account.type === 'asset') {
    return (
      <AssetFormSheet
        saved={saved}
        nameError={nameError}
        onCancel={() => router.back()}
        onSave={(edit) => save(edit.name, () => services.updateAsset(id, edit))}
      />
    );
  }
  if (account.type === 'investment') {
    return (
      <InvestmentFormSheet
        saved={saved}
        nameError={nameError}
        onCancel={() => router.back()}
        onSave={(edit) => save(edit.name, () => services.updateInvestment(id, edit))}
      />
    );
  }
  const kind = account.type === 'credit_card' ? 'credit_card' : 'cash_bank';
  return (
    <AccountFormSheet
      kind={kind}
      initial={{
        kind,
        name: account.name,
        institution: account.institution,
        currency: account.currency,
        balance: money(0, account.currency),
        color: account.color,
        cardTerms: account.cardTerms,
      }}
      saved={{ currencyLocked: detail.hasEntries }}
      nameError={nameError}
      onCancel={() => router.back()}
      onSubmit={({ balance: _balance, ...edit }) =>
        save(edit.name, () => services.updateAccount(id, edit))
      }
    />
  );
}
