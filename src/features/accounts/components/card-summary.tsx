import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Account } from '@/domain/accounts';
import type { CardStatus } from '@/domain/finance';
import { negate } from '@/domain/money';
import { formatDayMonth, formatMonthYear } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import {
  AmountText,
  Badge,
  Button,
  DueBadge,
  Icon,
  ListDivider,
  Notice,
  Surface,
  categoryColors,
  isCategoryColor,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { MsiPlans } from './msi-plans';

/** Flow 5 D: How much do I pay, and by when? Card, Available, To pay, statements. */
export function CardSummary({ account, status }: { account: Account; status: CardStatus }) {
  return (
    <View style={styles.summary}>
      <CardVisual account={account} />
      {status.available && status.limit && <AvailableBar account={account} status={status} />}
      <ToPayCard account={account} status={status} />
      <MsiPlans accountId={account.id} plans={status.plans} />
      <Statements accountId={account.id} status={status} />
    </View>
  );
}

function CardVisual({ account }: { account: Account }) {
  const { formatWholeAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  const terms = account.cardTerms!;
  const background = isCategoryColor(account.color) ? categoryColors[account.color] : colors.accent;
  return (
    <View
      accessible
      accessibilityLabel={`${account.name}${terms.last4 ? `, •••• ${terms.last4}` : ''}`}
      style={[styles.card, { backgroundColor: background }]}
      testID="card-visual"
    >
      <Text style={[typography.headline, { color: colors.onColor }]}>{account.name}</Text>
      <Text style={[typography.amountTile, styles.number, { color: colors.onColor }]}>
        •••• •••• •••• {terms.last4 ?? '••••'}
      </Text>
      <View style={styles.cardBottom}>
        <View>
          <Text style={[typography.label, styles.faded, { color: colors.onColor }]}>
            {t('cards.limit')}
          </Text>
          <Text style={[typography.amountTile, { color: colors.onColor }]}>
            {terms.creditLimit ? formatWholeAmount(terms.creditLimit) : '—'}
          </Text>
        </View>
        <Text style={[typography.subhead, { color: colors.onColor }]}>
          {t('cards.cutDue', { cut: terms.statementDay, due: terms.dueDay })}
        </Text>
      </View>
    </View>
  );
}

function AvailableBar({ account, status }: { account: Account; status: CardStatus }) {
  const { formatWholeAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  const limit = status.limit!.amountMinor;
  const share = limit > 0 ? Math.max(0, Math.min(1, status.available!.amountMinor / limit)) : 0;
  const fill = isCategoryColor(account.color) ? categoryColors[account.color] : colors.accent;
  return (
    <View style={styles.available}>
      <View style={styles.availableRow}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('cards.available')}
        </Text>
        <AmountText
          value={status.available!}
          size="tile"
          sign="negativeOnly"
          testID="card-available"
        />
        <View style={styles.flex} />
        <Text style={[typography.subhead, { color: colors.textTertiary }]}>
          {t('cards.availableOf', { limit: formatWholeAmount(status.limit!) })}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: fill }]} />
      </View>
    </View>
  );
}

function ToPayCard({ account, status }: { account: Account; status: CardStatus }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const [open, setOpen] = useState(false);
  const { statement } = status;
  const due = formatDayMonth(statement.dueOn, language);
  const amount = (value: Parameters<typeof formatAmount>[0]) =>
    `${value.currency} ${formatAmount(value, 'negativeOnly')}`;

  return (
    <Surface testID="card-to-pay">
      <View style={styles.toPayHead}>
        <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
          {t('cards.toPay')}
        </Text>
        <DueBadge badge={status.badge} daysLeft={status.daysLeft} />
      </View>
      {statement.toPay.amountMinor === 0 ? (
        <Text style={[typography.headline, { color: colors.textPrimary }]}>
          {t('cards.nothingDue')}
        </Text>
      ) : status.badge === 'paid' ? (
        <Text style={[typography.headline, { color: colors.income }]}>
          {t('cards.statementPaid', { day: formatDayMonth(status.cycle.closesOn, language) })}
        </Text>
      ) : (
        <View style={styles.hero}>
          <AmountText
            value={status.toPay}
            size="hero"
            sign="negativeOnly"
            colored={false}
            testID="card-to-pay-value"
          />
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {status.toPay.currency} · {t('cards.dueOn', { day: due })}
          </Text>
        </View>
      )}

      {status.badge === 'overdue' && (
        <Notice
          tone="warning"
          text={t('cards.overdueNote', { day: due, amount: amount(status.toPay) })}
        />
      )}
      {status.credit.amountMinor > 0 && (
        <Notice text={t('cards.credit', { amount: amount(status.credit) })} />
      )}
      {status.available && status.available.amountMinor < 0 && (
        <Notice
          tone="warning"
          text={t('cards.overLimit', { amount: amount(negate(status.available)) })}
        />
      )}

      {statement.toPay.amountMinor > 0 && (
        <View style={[styles.breakdown, { backgroundColor: colors.fieldBg }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            style={styles.breakdownHead}
            testID="card-breakdown"
          >
            <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
              {t('cards.breakdown')}
            </Text>
            <Icon
              name={open ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textTertiary}
            />
          </Pressable>
          {open && (
            <>
              <Line
                label={t('cards.statementCharges')}
                value={statement.overridden ? statement.toPay : statement.charges}
              />
              {statement.msiDue.amountMinor > 0 && (
                <Line label={t('cards.msiDue')} value={statement.msiDue} />
              )}
              <Line label={t('cards.paidSinceCut')} value={negate(statement.paid)} />
              <ListDivider inset={0} />
              <Line label={t('cards.toPay')} value={status.toPay} bold />
            </>
          )}
        </View>
      )}

      <Line label={t('cards.totalOwed')} value={status.owed} />
      <View style={styles.line}>
        <Text
          style={[typography.body, styles.flex, styles.regular, { color: colors.textSecondary }]}
        >
          {t('cards.statementCloses')}
        </Text>
        <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
          {formatDayMonth(status.cycle.closesOn, language)}
        </Text>
      </View>
      <Button
        label={t('cards.payCard')}
        icon="arrow-left-right"
        onPress={() => router.push({ pathname: '/pay-card', params: { id: account.id } })}
        testID="card-pay"
      />
      <View style={styles.mismatch}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('cards.mismatch')}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() =>
            router.push({ pathname: '/account/statement-amount', params: { id: account.id } })
          }
          testID="card-edit-amount"
        >
          <Text style={[typography.subhead, styles.link, { color: colors.accent }]}>
            {t('cards.edit')}
          </Text>
        </Pressable>
      </View>
    </Surface>
  );
}

function Line({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: Parameters<typeof AmountText>[0]['value'];
  bold?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <Text
        style={[
          typography.body,
          styles.flex,
          !bold && styles.regular,
          { color: bold ? colors.textPrimary : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
      <AmountText value={value} sign="negativeOnly" colored={false} />
    </View>
  );
}

function Statements({ accountId, status }: { accountId: string; status: CardStatus }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const shown = status.history.filter((s) => s.toPay.amountMinor > 0);
  if (shown.length === 0) return null;
  const tone = {
    paid: 'success',
    partial: 'warning',
    unpaid: 'expense',
    nothing_due: 'neutral',
  } as const;
  return (
    <Surface padded={false} testID="card-statements">
      <Text style={[typography.headline, styles.sectionTitle, { color: colors.textPrimary }]}>
        {t('cards.statements')}
      </Text>
      {shown.map((statement, index) => (
        <View key={statement.closedOn}>
          {index > 0 && <ListDivider inset={spacing.gutter} />}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({
                pathname: '/accounts/statement',
                params: { id: accountId, closed: statement.closedOn },
              })
            }
            testID={`statement-${statement.closedOn}`}
            style={({ pressed }) => [styles.statement, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <Text style={[typography.body, { color: colors.textPrimary }]}>
                {formatMonthYear(statement.closedOn, language)}
              </Text>
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('cards.statementRow', {
                  closed: formatDayMonth(statement.closedOn, language),
                  due: formatDayMonth(statement.dueOn, language),
                })}
              </Text>
            </View>
            <View style={styles.statementRight}>
              <AmountText value={statement.toPay} sign="negativeOnly" colored={false} />
              <Badge tone={tone[statement.status]} label={t(`cards.status.${statement.status}`)} />
            </View>
            <Icon name="chevron-right" size={16} color={colors.textTertiary} />
          </Pressable>
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.xl + 4,
  },
  flex: {
    flex: 1,
  },
  card: {
    gap: spacing.lg,
    padding: spacing.gutter + 4,
    borderRadius: radius.card,
    minHeight: 150,
    justifyContent: 'space-between',
  },
  number: {
    letterSpacing: 2,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  faded: {
    opacity: 0.8,
  },
  available: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  availableRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.md,
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: radius.pill,
  },
  toPayHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  breakdown: {
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.field,
  },
  breakdownHead: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 28,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
  },
  regular: {
    fontWeight: '400',
  },
  pressed: {
    opacity: 0.6,
  },
  mismatch: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  link: {
    fontWeight: '600',
  },
  sectionTitle: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
  },
  statement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.lg,
  },
  statementRight: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
});
