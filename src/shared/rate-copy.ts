import { type CurrencyCode, type FxRate, displayRate, orientRate } from '@/domain/money';
import type { LocalDate } from '@/domain/time';

import { formatDayMonth } from './format';
import type { AppLanguage, useT } from './i18n';

type Translate = ReturnType<typeof useT>['t'];

/** Flow 3 C rate pill: "1 USD = 18.42 MXN". */
export const rateLine = (rate: FxRate) => `1 ${rate.base} = ${displayRate(rate)} ${rate.quote}`;

/** Under the rate, 1 `base` = x: Banxico today 18.42 / Banxico 30 Oct 18.40 / offline. */
export function banxicoLine(
  t: Translate,
  language: AppLanguage,
  reference: (FxRate & { readonly date: LocalDate }) | null | undefined,
  base: CurrencyCode | null | undefined,
  today: LocalDate,
): string {
  if (!reference || !base) return t('quickAdd.banxicoOffline');
  const rate = displayRate(orientRate(reference, base));
  return reference.date === today
    ? t('quickAdd.banxicoToday', { rate })
    : t('quickAdd.banxicoOn', { date: formatDayMonth(reference.date, language), rate });
}
