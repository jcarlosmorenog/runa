import { useState } from 'react';

import { type AccountDraft, type AccountDraftKind, accountDraftIcon } from '@/domain/accounts';
import { BASE_CURRENCY } from '@/domain/finance';
import { type CurrencyCode, currency as currencyCode, money } from '@/domain/money';

import { amountInputText, parseAmountInput } from './format';

/** What the form produces; the caller adds the ids. */
export type AccountFields = Omit<AccountDraft, 'id' | 'openingId'>;

/** The form's currency choices (Flow 1, Flow 5 B): MXN or USD. */
export const ACCOUNT_FORM_CURRENCIES: readonly CurrencyCode[] = [
  BASE_CURRENCY,
  currencyCode('USD'),
];

const LAST4 = /^\d{4}$/;
const text = (amount: AccountDraft['balance'] | null | undefined) =>
  amount && amount.amountMinor !== 0 ? amountInputText(amount) : '';

/**
 * State and validation of the Cash & Bank / Credit card form (Flow 1 setup, Flow 5 B). Field
 * errors are codes; the screen turns them into copy.
 */
export function useAccountForm(kind: AccountDraftKind, initial?: AccountFields) {
  const isCard = kind === 'credit_card';
  const terms = initial?.cardTerms;
  const [name, setName] = useState(initial?.name ?? '');
  const [institution, setInstitution] = useState(initial?.institution ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(initial?.currency ?? BASE_CURRENCY);
  const [balanceText, setBalanceText] = useState(text(initial?.balance));
  const [color, setColor] = useState(initial?.color ?? (isCard ? 'purple' : 'blue'));
  const [last4, setLast4] = useState(terms?.last4 ?? '');
  const [limitText, setLimitText] = useState(text(terms?.creditLimit));
  const [statementDay, setStatementDay] = useState<number | null>(terms?.statementDay ?? null);
  const [dueDay, setDueDay] = useState<number | null>(terms?.dueDay ?? null);
  const [statementText, setStatementText] = useState(text(terms?.statementOverride));
  const [tried, setTried] = useState(false);

  const errors = {
    name: name.trim() ? null : ('required' as const),
    days: isCard && (statementDay === null || dueDay === null) ? ('required' as const) : null,
    last4: isCard && last4 && !LAST4.test(last4) ? ('digits' as const) : null,
  };

  /** Marks the form as submitted; returns the fields when valid. */
  function submit(): AccountFields | null {
    setTried(true);
    if (errors.name || errors.days || errors.last4) return null;
    const amount = (value: string) => parseAmountInput(value, currency);
    return {
      kind,
      name: name.trim(),
      institution: isCard ? null : institution.trim() || null,
      currency,
      balance: amount(balanceText) ?? money(0, currency),
      color,
      cardTerms: isCard
        ? {
            creditLimit: amount(limitText),
            statementDay: statementDay!,
            dueDay: dueDay!,
            last4: last4 || null,
            statementOverride: amount(statementText),
            statementOverrideFor: terms?.statementOverrideFor ?? null,
          }
        : null,
    };
  }

  return {
    kind,
    isCard,
    icon: accountDraftIcon({ kind, institution }),
    values: {
      name,
      institution,
      currency,
      balanceText,
      color,
      last4,
      limitText,
      statementDay,
      dueDay,
      statementText,
    },
    set: {
      name: setName,
      institution: setInstitution,
      currency: setCurrency,
      balanceText: setBalanceText,
      color: setColor,
      last4: (value: string) => setLast4(value.replace(/\D/g, '')),
      limitText: setLimitText,
      statementDay: setStatementDay,
      dueDay: setDueDay,
      statementText: setStatementText,
    },
    errors: tried ? errors : { name: null, days: null, last4: null },
    submit,
  };
}

export type AccountForm = ReturnType<typeof useAccountForm>;
