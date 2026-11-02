import { useState } from 'react';

import { editedTerms, rateFromPercent } from '@/application/loans';
import { useServices } from '@/di';
import { type LoanOutlook, loanOutlook } from '@/domain/finance';
import type { LoanView } from '@/domain/ports';
import { occurrence } from '@/domain/schedules';
import { formatRatePercent } from '@/shared/format';

const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/** Flow 5 E · Edit terms: rate, payments left, VAT, with a before → after preview. */
export function useLoanTermsForm(view: LoanView) {
  const services = useServices();
  const { terms, owed } = view;
  const [rateText, setRateText] = useState(formatRatePercent(terms.annualRate));
  const [leftText, setLeftText] = useState(String(view.left || 1));
  const [vat, setVat] = useState(terms.vatRate !== '0');

  const annualRate = rateFromPercent(rateText);
  const paymentsLeft = wholeNumber(leftText);
  const errors = { rate: annualRate === null, payments: !paymentsLeft || paymentsLeft < 1 };
  const firstDueOn =
    view.next?.occurredOn ?? occurrence(services.calendar.today(), { frequency: 'monthly' }, 1);

  let preview: { before: LoanOutlook; after: LoanOutlook } | null = null;
  if (annualRate !== null && paymentsLeft && owed.amountMinor > 0) {
    try {
      const next = editedTerms(terms, owed, view.paid, {
        annualRate,
        vatOnInterest: vat,
        paymentsLeft,
      });
      preview = {
        before: loanOutlook(owed, terms, firstDueOn),
        after: loanOutlook(owed, next, firstDueOn),
      };
    } catch {
      preview = null;
    }
  }

  async function save(): Promise<boolean> {
    if (annualRate === null || !paymentsLeft || errors.payments) return false;
    await services.updateLoanTerms(view.account.id, {
      annualRate,
      vatOnInterest: vat,
      paymentsLeft,
    });
    return true;
  }

  return {
    rateText,
    setRateText,
    leftText,
    setLeftText,
    vat,
    setVat,
    errors,
    firstDueOn,
    preview,
    canSave: !errors.rate && !errors.payments,
    save,
  };
}
