import { useState } from 'react';
import { Keyboard } from 'react-native';

import {
  ASSET_KIND_ICON,
  type AssetPurchaseDraft,
  purchaseLoanPayment,
} from '@/application/assets';
import { rateFromPercent } from '@/application/loans';
import { useServices } from '@/di';
import type { AssetKind } from '@/domain/accounts';
import { BASE_CURRENCY, INTEREST_VAT_RATE, amortization } from '@/domain/finance';
import { type CurrencyCode, type Money, money } from '@/domain/money';
import { occurrence } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';
import { parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';

export type PurchaseStep = 'what' | 'how' | 'loan' | 'review';
export type PayMode = 'savings_loan' | 'loan_only' | 'full';
export const TERM_CHIPS = [12, 24, 36, 48, 60, 72] as const;

const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/** Flow 6 · the Asset purchase wizard: every step's fields, checks and the live loan preview. */
export function useAssetPurchaseForm() {
  const services = useServices();
  const { t } = useT();
  const today = services.calendar.today();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];

  const [step, setStep] = useState<PurchaseStep>('what');
  const [returnToReview, setReturnToReview] = useState(false);
  // 1 · What you bought
  const [kind, setKind] = useState<AssetKind>('vehicle');
  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(BASE_CURRENCY);
  const [purchasedOn, setPurchasedOn] = useState<LocalDate>(today);
  // 2 · How you paid
  const [pay, setPay] = useState<PayMode>('savings_loan');
  const [chosenFrom, setFrom] = useState<string | null | undefined>(undefined);
  const [downText, setDownText] = useState('');
  const [loanText, setLoanText] = useState('');
  // 3 · Loan
  const [loanName, setLoanName] = useState<string | null>(null);
  const [lender, setLender] = useState('');
  const [rateText, setRateText] = useState('');
  const [vat, setVat] = useState(true);
  const [months, setMonths] = useState<number | 'custom'>(60);
  const [customText, setCustomText] = useState('');
  const [chosenFirst, setFirstPaymentOn] = useState<LocalDate | null>(null);
  const [chosenPayFrom, setPayFrom] = useState<string | null | undefined>(undefined);

  // Cash & Bank in the purchase currency (Flow 6 C); the first one until chosen.
  const sources = balances.filter(
    (b) =>
      (b.account.type === 'bank' || b.account.type === 'cash') && b.account.currency === currency,
  );
  const fromId = chosenFrom === undefined ? (sources[0]?.account.id ?? null) : chosenFrom;
  const from = sources.find((b) => b.account.id === fromId) ?? null;

  const price = parseAmountInput(priceText, currency);
  const priceMinor = price?.amountMinor ?? 0;
  const typedDown = parseAmountInput(downText, currency);
  const down: Money | null =
    pay === 'loan_only' ? null : pay === 'full' ? (typedDown ?? price) : typedDown;
  // The loan amount is an estimate (gray) until typed: price − down payment.
  const loanEstimate =
    pay === 'full' ? null : money(priceMinor - (down?.amountMinor ?? 0), currency);
  const typedLoan = parseAmountInput(loanText, currency);
  const loanAmount = pay === 'full' ? null : (typedLoan ?? loanEstimate);
  const coveredMinor = (down?.amountMinor ?? 0) + (loanAmount?.amountMinor ?? 0);
  const covered = money(coveredMinor, currency);
  const gap = coveredMinor - priceMinor;

  const steps: PurchaseStep[] =
    pay === 'full' ? ['what', 'how', 'review'] : ['what', 'how', 'loan', 'review'];
  const term = months === 'custom' ? wholeNumber(customText) : months;
  const annualRate = rateFromPercent(rateText);
  const firstPaymentOn = chosenFirst ?? occurrence(purchasedOn, { frequency: 'monthly' }, 1);
  const payFromId =
    chosenPayFrom === undefined ? (fromId ?? sources[0]?.account.id ?? null) : chosenPayFrom;
  const defaultLoanName = name.trim() ? t('purchase.loanName', { name: name.trim() }) : '';

  const errors = {
    future: purchasedOn > today,
    rate: annualRate === null,
    term: !term || term < 1 || term > 480,
    first: firstPaymentOn <= purchasedOn,
  };
  const valid: Record<PurchaseStep, boolean> = {
    what: !!name.trim() && priceMinor > 0 && !errors.future,
    how:
      priceMinor > 0 &&
      gap === 0 &&
      // An empty down payment with the loan covering the price is simply a loan-only purchase.
      (pay !== 'full' || (down?.amountMinor ?? 0) > 0) &&
      (pay === 'full' || (loanAmount?.amountMinor ?? 0) > 0),
    loan:
      pay === 'full' ||
      (!!(loanName ?? defaultLoanName).trim() && !errors.rate && !errors.term && !errors.first),
    review: true,
  };

  // The live preview (Flow 5 B card): payment, count, last date, interest + VAT, first rows.
  let preview = null;
  if (loanAmount && loanAmount.amountMinor > 0 && annualRate !== null && term && !errors.term) {
    try {
      const vatRate = vat ? INTEREST_VAT_RATE : '0';
      const payment = purchaseLoanPayment({
        amount: loanAmount,
        annualRate,
        vatOnInterest: vat,
        months: term,
      });
      const rows = amortization(loanAmount, { annualRate, vatRate, payment }, firstPaymentOn);
      const cost = rows.reduce((sum, r) => sum + r.interest.amountMinor + r.vat.amountMinor, 0);
      preview = {
        payment,
        count: rows.length,
        last: rows.at(-1)!.dueOn,
        cost: money(cost, currency),
        rows: rows.slice(0, 3),
        // Back-dated purchases: payments already due go to To confirm (Flow 6 D).
        dueBefore: rows.filter((r) => r.dueOn < today).length,
      };
    } catch {
      preview = null;
    }
  }

  const index = steps.indexOf(step);
  function next() {
    if (!valid[step]) return;
    Keyboard.dismiss();
    if (returnToReview) {
      setReturnToReview(false);
      setStep('review');
      return;
    }
    setStep(steps[Math.min(index + 1, steps.length - 1)]!);
  }
  function back() {
    setStep(steps[Math.max(index - 1, 0)]!);
  }
  /** Review → Edit a section; Next comes back to Review. */
  function edit(target: PurchaseStep) {
    setReturnToReview(true);
    setStep(target);
  }

  function draft(): AssetPurchaseDraft | null {
    if (!price || !valid.what || !valid.how || !valid.loan) return null;
    const loan =
      pay === 'full' || !loanAmount || annualRate === null || !term
        ? null
        : {
            id: services.newId(),
            scheduleId: services.newId(),
            name: (loanName ?? defaultLoanName).trim(),
            lender: lender.trim() || null,
            amount: loanAmount,
            annualRate,
            vatOnInterest: vat,
            months: term,
            firstPaymentOn,
            payFromAccountId: payFromId,
            color: 'pink',
          };
    return {
      assetId: services.newId(),
      purchaseId: services.newId(),
      name: name.trim(),
      kind,
      currency,
      price,
      purchasedOn,
      icon: ASSET_KIND_ICON[kind],
      color: 'gray',
      downPayment: down && down.amountMinor > 0 ? { fromAccountId: fromId, amount: down } : null,
      loan,
    };
  }

  const dirty = !!(name.trim() || priceText.trim());

  return {
    today,
    step,
    steps,
    index,
    valid,
    errors,
    dirty,
    next,
    back,
    edit,
    draft,
    what: {
      kind,
      setKind,
      name,
      setName,
      priceText,
      setPriceText,
      currency,
      setCurrency: (code: CurrencyCode) => {
        setCurrency(code);
        setFrom(undefined);
        setPayFrom(undefined);
      },
      purchasedOn,
      setPurchasedOn,
      price,
    },
    how: {
      pay,
      setPay,
      sources,
      from,
      fromId,
      setFrom,
      downText,
      setDownText,
      down,
      loanText,
      setLoanText,
      loanAmount,
      loanEstimate,
      loanTyped: !!typedLoan,
      covered,
      gap: money(Math.abs(gap), currency),
      state: gap === 0 ? ('covered' as const) : gap < 0 ? ('missing' as const) : ('over' as const),
      // Not blocking (Flow 6 C): the account may go negative.
      balanceAfter:
        from && down && pay !== 'loan_only'
          ? money(from.balance.amountMinor - down.amountMinor, currency)
          : null,
    },
    loan: {
      name: loanName ?? defaultLoanName,
      setName: setLoanName,
      lender,
      setLender,
      amount: loanAmount,
      rateText,
      setRateText,
      vat,
      setVat,
      months,
      setMonths,
      customText,
      setCustomText,
      firstPaymentOn,
      setFirstPaymentOn,
      payFromId,
      setPayFrom,
      payFromAccount: sources.find((b) => b.account.id === payFromId)?.account ?? null,
      preview,
    },
  };
}
