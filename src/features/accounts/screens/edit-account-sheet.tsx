import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/di';
import { DomainError } from '@/domain/errors';
import { money } from '@/domain/money';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AccountFormSheet, useToast } from '@/ui';

/** Flow 5 H: Edit a Cash & Bank or Credit card account (no balance; Adjust balance does that). */
export function EditAccountSheet() {
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useObservable(services.ledger.account(id));
  const [nameError, setNameError] = useState<string | null>(null);
  if (!detail) return null;

  const { account } = detail;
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
      onSubmit={async ({ balance: _balance, ...edit }) => {
        try {
          await services.updateAccount(id, edit);
          router.back();
          toast.show({ message: t('accounts.saved') });
        } catch (error) {
          if (error instanceof DomainError && error.code === 'duplicate_name') {
            setNameError(t('accountForm.nameTaken', { name: edit.name }));
            return;
          }
          toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
        }
      }}
    />
  );
}
