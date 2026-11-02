import { useState } from 'react';

import { type LoanDraft, loanTermsOf, rateFromPercent } from '@/application/loans';
import { useServices } from '@/di';
import { type AmortizationRow, BASE_CURRENCY, amortization } from '@/domain/finance';
import type { CurrencyCode, Money } from '@/domain/money';
import { occurrence } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';
import { parseAmountInput } from '@/shared/format';
import { useObservable } from '@/shared/use-observable';

type LoanErrors = { owed: boolean; rate: boolean; payments: boolean; total: boolean };

const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/** Flow 5 B · Loan: an existing loan's form, its checks and the live payment preview. */
export function useLoanForm() {
  const services = useServices();
  const today = services.calendar.today();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];

  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(BASE_CURRENCY);
  const [owedText, setOwedText] = useState('');
  const [rateText, setRateText] = useState('');
  const [vat, setVat] = useState(true);
  const [leftText, setLeftText] = useState('');
  const [totalText, setTotalText] = useState('');
  const [nextPaymentOn, setNextPaymentOn] = useState<LocalDate>(
    occurrence(today, { frequency: 'monthly' }, 1),
  );
  const [payFrom, setPayFrom] = useState<string | null | undefined>(undefined);
  const [color, setColor] = useState('pink');
  const [tried, setTried] = useState(false);

  // Scheduled payments come from cash or a bank in the loan's currency.
  const sources = balances
    .map((b) => b.account)
    .filter((a) => (a.type === 'bank' || a.type === 'cash') && a.currency === currency);
  // Until chosen: the first one; "Don't schedule payments" is null.
  const payFromId = payFrom === undefined ? (sources[0]?.id ?? null) : payFrom;
  const payFromAccount = sources.find((a) => a.id === payFromId) ?? null;

  const owed = parseAmountInput(owedText, currency);
  const annualRate = rateFromPercent(rateText);
  const paymentsLeft = wholeNumber(leftText);
  const totalPayments = totalText.trim() ? wholeNumber(totalText) : null;
  const errors: LoanErrors = {
    owed: !owed || owed.amountMinor <= 0,
    rate: annualRate === null,
    payments: !paymentsLeft || paymentsLeft < 1,
    total:
      !!totalText.trim() &&
      (totalPayments === null || (paymentsLeft !== null && totalPayments < paymentsLeft)),
  };
  const valid = !!name.trim() && !Object.values(errors).some(Boolean);

  // The live preview: monthly payment, last date and the first 3 rows.
  let preview: { payment: Money; last: LocalDate; rows: AmortizationRow[] } | null = null;
  if (owed && annualRate !== null && paymentsLeft && !errors.owed && !errors.total) {
    try {
      const terms = loanTermsOf({
        currency,
        owed,
        annualRate,
        vatOnInterest: vat,
        paymentsLeft,
        totalPayments,
        payFromAccountId: payFromId,
      });
      const rows = amortization(owed, terms, nextPaymentOn);
      preview = { payment: terms.payment, last: rows.at(-1)!.dueOn, rows: rows.slice(0, 3) };
    } catch {
      preview = null;
    }
  }

  function draft(): LoanDraft | null {
    setTried(true);
    if (!valid || !owed || annualRate === null || !paymentsLeft) return null;
    return {
      id: services.newId(),
      openingId: services.newId(),
      scheduleId: services.newId(),
      name,
      institution: institution.trim() || null,
      currency,
      owed,
      annualRate,
      vatOnInterest: vat,
      paymentsLeft,
      totalPayments,
      nextPaymentOn,
      payFromAccountId: payFromId,
      color,
    };
  }

  return {
    values: { name, institution, currency, owedText, rateText, vat, leftText, totalText, color },
    set: {
      name: setName,
      institution: setInstitution,
      currency: (code: CurrencyCode) => {
        setCurrency(code);
        setPayFrom(undefined);
      },
      owedText: setOwedText,
      rateText: setRateText,
      vat: setVat,
      leftText: setLeftText,
      totalText: setTotalText,
      nextPaymentOn: setNextPaymentOn,
      payFrom: setPayFrom,
      color: setColor,
    },
    nextPaymentOn,
    sources,
    payFromAccount,
    errors: {
      owed: tried && errors.owed,
      rate: tried && errors.rate,
      payments: tried && errors.payments,
      total: errors.total,
    },
    canAdd: !!name.trim(),
    preview,
    draft,
  };
}
