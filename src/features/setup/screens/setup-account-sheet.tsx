import { router, useLocalSearchParams } from 'expo-router';

import { useServices } from '@/di';
import type { AccountDraft, AccountDraftKind } from '@/domain/accounts';
import { AccountFormSheet } from '@/ui';

import { useSetup } from '../hooks/use-setup';

type Params = { kind?: AccountDraftKind; id?: string };

/** Flow 1 step "Accounts": add or edit an account before Finish. Nothing is saved until then. */
export function SetupAccountSheet() {
  const services = useServices();
  const params = useLocalSearchParams<Params>();
  const { progress, update } = useSetup();
  if (!progress) return null;
  const existing = progress.accounts.find((a) => a.id === params.id);

  return (
    <AccountFormSheet
      kind={existing?.kind ?? params.kind ?? 'cash_bank'}
      initial={existing}
      onCancel={() => router.back()}
      onSubmit={(fields) => {
        const account: AccountDraft = {
          ...fields,
          id: existing?.id ?? services.newId(),
          openingId: existing?.openingId ?? services.newId(),
        };
        update({
          accounts: existing
            ? progress.accounts.map((a) => (a.id === account.id ? account : a))
            : [...progress.accounts, account],
        });
        router.back();
      }}
      onDelete={
        existing
          ? () => {
              update({ accounts: progress.accounts.filter((a) => a.id !== existing.id) });
              router.back();
            }
          : undefined
      }
    />
  );
}
