import type { Money } from '@/domain/money';
import { formatPercent } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';

/**
 * "▲ 6.7 % vs 64,100" (or "— first month" without a previous period). `now` and `previous` are
 * compared as signed amounts.
 */
export function useChangeCopy() {
  const { t } = useT();
  const { formatWholeAmount, masked } = useMaskedAmounts();
  return (
    now: Money,
    previous: Money | null,
    key: 'insights.change' | 'insights.vsLastMonth' = 'insights.change',
  ) => {
    if (!previous) return t('insights.firstMonthCompare');
    const change =
      previous.amountMinor !== 0
        ? (now.amountMinor - previous.amountMinor) / Math.abs(previous.amountMinor)
        : null;
    return t(key, {
      arrow: change === null || change >= 0 ? '▲' : '▼',
      percent: masked ? '•••' : change === null ? '—' : formatPercent(Math.abs(change)),
      amount: formatWholeAmount(previous),
    });
  };
}
