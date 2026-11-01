import { router } from 'expo-router';

import { useServices } from '@/di';
import { negate } from '@/domain/money';
import { formatDayRange, spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Surface, SummaryCard, useTheme } from '@/ui';

import { useLedgerDay } from '../hooks/use-ledger-day';

/** R8: income − expenses from the 1st of the month to the selected day, in MXN. Tap → Insights. */
export function NetBalanceCard() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { ledger } = useServices();
  const { day } = useLedgerDay();
  const totals = useObservable(ledger.monthToDate(day));
  const hidden = useHideAmounts((s) => s.hidden);
  if (!totals) return <Surface>{null}</Surface>;

  const range = formatDayRange(totals.from, totals.to, language);
  const a11yAmount = hidden ? t('amount.hidden') : spokenAmount(totals.net, language);

  return (
    <SummaryCard
      label={t('ledger.netBalance')}
      caption={range}
      linkLabel={t('ledger.insights')}
      value={totals.net}
      approximate={totals.approximate}
      tiles={[
        {
          label: t('ledger.income'),
          icon: 'arrow-down-left',
          iconColor: colors.income,
          value: totals.income,
        },
        {
          label: t('ledger.expenses'),
          icon: 'arrow-up-right',
          iconColor: colors.expense,
          value: negate(totals.expenses),
        },
      ]}
      onPress={() => router.navigate('/insights')}
      accessibilityLabel={t('ledger.netBalanceA11y', { range, amount: a11yAmount })}
      accessibilityHint={totals.approximate ? t('ledger.approximate') : undefined}
      testID="net-balance"
    />
  );
}
