import { DomainError } from '../errors';
import { add, type CurrencyCode, type Money } from '../money';
import type { Posting } from './posting';

/** Invariant 1: postings balance to zero per currency (cross-currency goes through FX Conversion). */
export function assertBalanced(postings: readonly Posting[]): void {
  if (postings.length < 2) {
    throw new DomainError('too_few_postings', 'A transaction needs at least two postings');
  }
  const totals = new Map<CurrencyCode, Money>();
  for (const p of postings) {
    if (p.amount.amountMinor === 0) {
      throw new DomainError('zero_posting', 'Postings must have a non-zero amount');
    }
    const total = totals.get(p.amount.currency);
    totals.set(p.amount.currency, total ? add(total, p.amount) : p.amount);
  }
  const unbalanced = [...totals.values()].filter((total) => total.amountMinor !== 0);
  if (unbalanced.length > 0) {
    const detail = unbalanced.map((t) => `${t.currency} ${t.amountMinor}`).join(', ');
    throw new DomainError('unbalanced', `Postings do not balance: ${detail}`);
  }
}
