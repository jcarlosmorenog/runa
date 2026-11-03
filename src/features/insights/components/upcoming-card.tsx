import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { InsightsView } from '@/domain/ports';
import type { UpcomingItem } from '@/domain/insights';
import { dateParts } from '@/domain/time';
import { formatMonth } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { repeatBadge } from '@/shared/repeat-copy';
import { AmountText, Badge, Icon, LinkButton, radius, spacing, typography, useTheme } from '@/ui';

import { InsightsCard } from './card';

const FIRST = 5;

/**
 * Flow 8 D · Upcoming (current month): the next 30 days, overdue first, with the Set aside chip.
 * A scheduled or loan row opens Confirm; a card due row opens Pay.
 */
export function UpcomingCard({
  upcoming,
  today,
}: {
  upcoming: NonNullable<InsightsView['upcoming']>;
  today: string;
}) {
  const { colors } = useTheme();
  const { t } = useT();
  const { formatAmount } = useMaskedAmounts();
  const { items, setAside } = upcoming;
  return (
    <InsightsCard
      title={t('insights.upcoming')}
      right={
        items.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/set-aside')}
            style={[styles.chip, { backgroundColor: colors.accentSoft }]}
            testID="insights-set-aside"
          >
            <Text style={[typography.badge, { color: colors.accent }]}>
              {t('insights.setAside', { amount: formatAmount(setAside, 'negativeOnly') })}
            </Text>
            <Icon name="chevron-right" size={12} color={colors.accent} />
          </Pressable>
        ) : undefined
      }
      testID="insights-upcoming"
    >
      <Text style={[typography.subhead, styles.sub, { color: colors.textSecondary }]}>
        {t('insights.next30')}
      </Text>
      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {t('insights.nothingUpcoming')}
          </Text>
          <LinkButton
            icon="circle-plus"
            label={t('insights.addRepeating')}
            onPress={() => router.navigate('/')}
            testID="insights-add-repeating"
          />
        </View>
      ) : (
        items
          .slice(0, FIRST)
          .map((item) => <UpcomingRow key={rowKey(item)} item={item} today={today} />)
      )}
      {items.length > FIRST && (
        <LinkButton
          label={t('insights.seeAllUpcoming', { count: items.length })}
          onPress={() => router.push('/insights/upcoming')}
          testID="insights-upcoming-all"
        />
      )}
    </InsightsCard>
  );
}

export const rowKey = (item: UpcomingItem) =>
  item.kind === 'card_due' ? `card:${item.card.account.id}` : item.entry.id;

export function UpcomingRow({ item, today }: { item: UpcomingItem; today: string }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const due = item.day === today;
  const title = item.kind === 'card_due' ? item.card.account.name : nameOf(item);
  const amount =
    item.kind === 'card_due'
      ? { ...item.card.toPay, amountMinor: -item.card.toPay.amountMinor }
      : item.outgoing && item.entry.amount.amountMinor > 0
        ? { ...item.entry.amount, amountMinor: -item.entry.amount.amountMinor }
        : item.entry.amount;
  const open = () =>
    item.kind === 'card_due'
      ? router.push({ pathname: '/pay-card', params: { id: item.card.account.id } })
      : router.push({ pathname: '/confirm', params: { id: item.entry.id } });
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`insights-upcoming-${rowKey(item)}`}
    >
      <View style={[styles.date, { backgroundColor: colors.fieldBg }]}>
        <Text
          style={[
            typography.code,
            { color: due || item.overdue ? colors.expense : colors.textSecondary },
          ]}
        >
          {formatMonth(item.day, language).toUpperCase()}
        </Text>
        <Text style={[typography.headline, { color: colors.textPrimary }]}>
          {dateParts(item.day).day}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text numberOfLines={1} style={[typography.body, { color: colors.textPrimary }]}>
          {title}
        </Text>
        <View style={styles.meta}>
          {item.kind === 'card_due' && <Badge label={t('insights.cardDue')} tone="neutral" />}
          {item.kind === 'entry' && item.entry.kind === 'loan_payment' && (
            <Badge label={t('insights.loanBadge')} tone="neutral" />
          )}
          <Text numberOfLines={1} style={[typography.subhead, { color: colors.textSecondary }]}>
            {subtitle(item, t)}
          </Text>
          {item.overdue && <Badge label={t('insights.overdue')} tone="expense" />}
          {due && !item.overdue && <Badge label={t('insights.dueToday')} tone="expense" />}
        </View>
      </View>
      <AmountText value={amount} size="row" sign="exceptZero" />
    </Pressable>
  );
}

function subtitle(item: UpcomingItem, t: ReturnType<typeof useT>['t']) {
  if (item.kind === 'card_due') return t('insights.toPay');
  if (item.payment) {
    return item.payment.total
      ? t('insights.paymentOf', { number: item.payment.number, total: item.payment.total })
      : t('insights.paymentNumber', { number: item.payment.number });
  }
  return [item.entry.category?.name, item.entry.repeat && repeatBadge(t, item.entry.repeat)]
    .filter(Boolean)
    .join(' · ');
}

const nameOf = (item: Extract<UpcomingItem, { kind: 'entry' }>) =>
  item.entry.description || item.entry.category?.name || item.entry.account.name;

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  sub: {
    marginTop: -spacing.sm,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
  },
  pressed: {
    opacity: 0.6,
  },
  date: {
    alignItems: 'center',
    width: 40,
    paddingVertical: 4,
    borderRadius: 8,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  flex: {
    flex: 1,
  },
});
