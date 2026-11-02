import { useServices } from '@/di';
import { BASE_CURRENCY, type DatedRate, RATE_FRESH_DAYS } from '@/domain/finance';
import type { CurrencyCode } from '@/domain/money';
import { type LocalDate, addDays, daysBetween } from '@/domain/time';
import { useObservable } from '@/shared/use-observable';

/** One day of one pair in Recent rates: Banxico's, and the manual one that replaces it. */
export type RecentRate = {
  readonly date: LocalDate;
  readonly base: CurrencyCode;
  readonly banxico: string | null;
  readonly manual: string | null;
};

/** Banxico's newest rate and how fresh it is (Flow 9 C: today, weekend, offline, none yet). */
export type SourceState =
  | { readonly kind: 'none' }
  | { readonly kind: 'today' | 'earlier' | 'stale'; readonly rate: DatedRate };

const RECENT_DAYS = 30;

/** Flow 9 C · Exchange rates: Banxico's card, the last 30 days and the manual rates. */
export function useExchangeRates() {
  const services = useServices();
  const today = services.calendar.today();
  const rates = useObservable(services.ledger.rates());
  const accounts = useObservable(services.ledger.accountBalances()) ?? [];

  // The pairs worth showing: each foreign account currency against MXN, USD first.
  const foreign = [
    ...new Set(accounts.map((b) => b.account.currency).filter((code) => code !== BASE_CURRENCY)),
  ];
  const usd = 'USD' as CurrencyCode;
  const currencies = [usd, ...foreign.filter((code) => code !== usd)];

  const all = (rates ?? []).filter((r) => r.quote === BASE_CURRENCY);
  const banxico = all.find((r) => r.source === 'banxico' && r.base === currencies[0]);
  const age = banxico ? daysBetween(banxico.date, today) : null;
  const source: SourceState = !banxico
    ? { kind: 'none' }
    : {
        kind: age === 0 ? 'today' : age! <= RATE_FRESH_DAYS ? 'earlier' : 'stale',
        rate: banxico,
      };

  const since = addDays(today, -(RECENT_DAYS - 1));
  const recent = new Map<string, RecentRate>();
  for (const rate of all) {
    if (rate.date < since) continue;
    const key = `${rate.date}:${rate.base}`;
    const row = recent.get(key) ?? {
      date: rate.date,
      base: rate.base,
      banxico: null,
      manual: null,
    };
    recent.set(key, { ...row, [rate.source]: rate.rate });
  }

  return {
    loading: rates === undefined,
    today,
    currencies,
    source,
    /** Newest first. */
    recent: [...recent.values()],
    manual: all.filter((r) => r.source === 'manual'),
    /** Recent rows name their pair only when there is more than one. */
    showPair: new Set(all.map((r) => r.base)).size > 1,
  };
}
