import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { UPCOMING_DAYS } from '@/domain/insights';
import { money, subtract } from '@/domain/money';
import { addDays } from '@/domain/time';
import { formatDayMonth } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AmountText, Icon, ListDivider, Notice, radius, spacing, typography, useTheme } from '@/ui';

import { UpcomingRow, rowKey } from '../components/upcoming-card';

/**
 * Flow 8 D · Set aside: what leaves your cash in the next 30 days against what is liquid now.
 * Incoming money and moves between your own cash accounts are not counted.
 */
export function SetAsideSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { formatAmount } = useMaskedAmounts();
  const services = useServices();
  const today = services.calendar.today();
  const view = useObservable(services.ledger.insights(today, today));
  if (!view?.upcoming) return null;
  const { items, setAside } = view.upcoming;
  const outgoing = items.filter((i) => i.outgoing);
  const liquid =
    view.netWorth.groups.find((g) => g.key === 'cash_bank')?.subtotal ??
    money(0, setAside.currency);
  const after = subtract(liquid, setAside);
  const short = after.amountMinor < 0;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
      testID="set-aside"
    >
      <View style={styles.total}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('insights.setAsideHeader')}
        </Text>
        <AmountText
          value={setAside}
          size="hero"
          sign="negativeOnly"
          colored={false}
          testID="set-aside-total"
        />
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('insights.setAsideKeep', {
            day: formatDayMonth(addDays(today, UPCOMING_DAYS - 1), language),
          })}
        </Text>
      </View>

      <View style={[styles.block, { backgroundColor: colors.fieldBg }]}>
        {outgoing.map((item, index) => (
          <View key={rowKey(item)}>
            {index > 0 && <ListDivider inset={52} />}
            <UpcomingRow item={item} today={today} />
          </View>
        ))}
      </View>

      <View style={[styles.block, { backgroundColor: colors.fieldBg }]}>
        <Line label={t('insights.liquidNow')}>
          <AmountText value={liquid} size="row" sign="negativeOnly" />
        </Line>
        <ListDivider />
        <Line label={t('insights.afterSetAside')}>
          <AmountText value={after} size="row" sign="negativeOnly" testID="set-aside-after" />
        </Line>
      </View>
      <View style={styles.verdict} testID={short ? 'set-aside-short' : 'set-aside-enough'}>
        <Icon
          name={short ? 'triangle-alert' : 'circle-check'}
          size={18}
          color={short ? colors.warningText : colors.income}
        />
        <View style={styles.flex}>
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {short ? t('insights.notEnough') : t('insights.enough')}
          </Text>
          {short && (
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('insights.shortBy', {
                amount: formatAmount(money(-after.amountMinor, after.currency), 'negativeOnly'),
              })}
            </Text>
          )}
        </View>
      </View>
      {view.netWorth.approximate && <Notice text={t('insights.approximate')} />}

      <View style={styles.note}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('insights.notCounted')}
        </Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('insights.notCountedBody')}
        </Text>
      </View>
    </ScrollView>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 2,
  },
  total: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  block: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.field,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  verdict: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  note: {
    gap: 2,
  },
  flex: {
    flex: 1,
  },
});
