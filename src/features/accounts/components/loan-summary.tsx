import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type LoanTable, loanTable } from '@/application/loans';
import { useServices } from '@/di';
import type { Money } from '@/domain/money';
import type { LoanView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { DUE_TONE, duePill } from '@/shared/due-copy';
import { formatDay, formatMonthYear, formatRatePercent } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  Badge,
  Button,
  CategoryIcon,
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

type LoanSummaryProps = {
  view: LoanView;
  today: LocalDate;
  onArchive: () => void;
};

/** Flow 5 E: How much is left, and when is the next payment? */
export function LoanSummary({ view, today, onArchive }: LoanSummaryProps) {
  const { t } = useT();
  const table = loanTable(view);
  const paidOff = view.owed.amountMinor <= 0;
  return (
    <View style={styles.summary}>
      <LoanHeader view={view} />
      <Remaining view={view} table={table} />
      {paidOff ? (
        <PaidOff table={table} onArchive={onArchive} />
      ) : view.next ? (
        <NextPayment view={view} today={today} />
      ) : (
        <Button
          label={t('loans.extraPayment')}
          icon="plus"
          variant="secondary"
          onPress={() => openExtraPayment(view.account.id)}
          testID="loan-extra"
        />
      )}
      {!paidOff && <Totals table={table} />}
      {table.rows.length > 0 && <TableLink view={view} />}
    </View>
  );
}

const openExtraPayment = (id: string) =>
  router.push({ pathname: '/account/extra-payment', params: { id } });

function LoanHeader({ view }: { view: LoanView }) {
  const { formatWholeAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  // Flow 5 E (from Flow 6): the asset this loan bought.
  const asset = (useObservable(services.ledger.accountBalances()) ?? []).find(
    (b) => b.account.assetTerms?.linkedLoanId === view.account.id,
  );
  const { account, terms } = view;
  const subtitle = [
    account.institution,
    account.currency,
    t('loans.yearly', { rate: formatRatePercent(terms.annualRate) }),
    terms.vatRate !== '0' ? t('loans.vatOn') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.header}>
      <CategoryIcon icon={account.icon} color={account.color} />
      <View style={styles.flex}>
        <Text accessibilityRole="header" style={[typography.title, { color: colors.textPrimary }]}>
          {account.name}
        </Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{subtitle}</Text>
        {asset && (
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              router.push({ pathname: '/accounts/[id]', params: { id: asset.account.id } })
            }
            testID="loan-bought-with"
          >
            <Text style={[typography.subhead, { color: colors.accent }]}>
              {t('loans.boughtWith', {
                name: asset.account.name,
                amount: formatWholeAmount(asset.balance),
              })}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Remaining({ view, table }: { view: LoanView; table: LoanTable }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { paid, left, terms, account } = view;
  const paidOff = view.owed.amountMinor <= 0;
  const total = terms.totalPayments;
  const date = table.lastDueOn;
  const line = !date
    ? null
    : paidOff
      ? total && paid === total
        ? t('loans.progressDone', { paid, total, date: formatDay(date, language) })
        : t('loans.progressDoneNoTotal', { paid, date: formatDay(date, language) })
      : total && paid + left === total
        ? t('loans.progressOf', { paid, total, date: formatMonthYear(date, language) })
        : t('loans.progressLeft', { paid, left, date: formatMonthYear(date, language) });
  const share = paidOff ? 1 : paid + left > 0 ? paid / (paid + left) : 0;
  const fill = isCategoryColor(account.color) ? categoryColors[account.color] : colors.accent;
  return (
    <View style={styles.remaining}>
      <Text style={[typography.label, { color: colors.textSecondary }]}>
        {t('loans.remaining')}
      </Text>
      <AmountText
        value={view.owed}
        size="hero"
        sign="negativeOnly"
        tone={paidOff ? 'income' : 'expense'}
        code="after"
        testID="loan-remaining"
      />
      {line && (
        <>
          <View style={[styles.track, { backgroundColor: colors.border }]}>
            <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: fill }]} />
          </View>
          <Text
            style={[typography.subhead, { color: colors.textSecondary }]}
            testID="loan-progress"
          >
            {line}
          </Text>
        </>
      )}
    </View>
  );
}

function NextPayment({ view, today }: { view: LoanView; today: LocalDate }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const next = view.next!;
  const split = next.split!;
  const pill = duePill(t, language, next.occurredOn, today);
  const base = isCategoryColor(view.account.color)
    ? categoryColors[view.account.color]
    : colors.accent;
  const parts: { key: string; label: string; value: Money; opacity: number }[] = [
    { key: 'principal', label: t('loans.principal'), value: split.principal, opacity: 1 },
    { key: 'interest', label: t('loans.interest'), value: split.interest, opacity: 0.55 },
    { key: 'vat', label: t('loans.colVat'), value: split.vat, opacity: 0.25 },
  ];
  return (
    <Surface testID="loan-next">
      <View style={styles.nextHead}>
        <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
          {t('loans.nextPaymentLabel')}
        </Text>
        <Badge
          label={pill.label}
          tone={DUE_TONE[pill.state]}
          icon={pill.state === 'overdue' ? 'circle-alert' : 'clock'}
        />
      </View>
      <AmountText
        value={next.amount}
        size="hero"
        sign="negativeOnly"
        colored={false}
        code="after"
        testID="loan-next-amount"
      />
      <View style={styles.bar}>
        {parts
          .filter((p) => p.value.amountMinor > 0)
          .map((p) => (
            <View
              key={p.key}
              style={{ flex: p.value.amountMinor, backgroundColor: base, opacity: p.opacity }}
            />
          ))}
      </View>
      <View style={styles.legend}>
        {parts.map((p) => (
          <View
            key={p.key}
            accessible
            accessibilityLabel={`${p.label} ${formatAmount(p.value, 'negativeOnly')}`}
            style={styles.legendItem}
          >
            <View style={styles.legendHead}>
              <View style={[styles.dot, { backgroundColor: base, opacity: p.opacity }]} />
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>{p.label}</Text>
            </View>
            <AmountText value={p.value} size="tile" sign="negativeOnly" colored={false} />
          </View>
        ))}
      </View>
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button
            label={t('loans.pay')}
            icon="check"
            onPress={() => router.push({ pathname: '/confirm', params: { id: next.id } })}
            testID="loan-pay"
          />
        </View>
        <View style={styles.flex}>
          <Button
            label={t('loans.extraPayment')}
            icon="plus"
            variant="secondary"
            onPress={() => openExtraPayment(view.account.id)}
            testID="loan-extra"
          />
        </View>
      </View>
    </Surface>
  );
}

function Totals({ table }: { table: LoanTable }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  const row = (label: string, value: string, testID: string) => (
    <View style={styles.totalRow} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[typography.body, styles.flex, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[typography.amountRow, { color: colors.textPrimary }]} testID={testID}>
        {value}
      </Text>
    </View>
  );
  return (
    <Surface padded={false}>
      {row(
        t('loans.interestPaid'),
        formatAmount(table.interestPaid, 'negativeOnly'),
        'loan-interest-paid',
      )}
      <ListDivider inset={spacing.gutter} />
      {row(
        t('loans.interestLeft'),
        t('loans.approx', { amount: formatAmount(table.interestLeft, 'negativeOnly') }),
        'loan-interest-left',
      )}
    </Surface>
  );
}

function TableLink({ view }: { view: LoanView }) {
  const { colors } = useTheme();
  const { t } = useT();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/accounts/amortization', params: { id: view.account.id } })
      }
      style={({ pressed }) => [
        styles.link,
        { backgroundColor: colors.surface },
        pressed && styles.pressed,
      ]}
      testID="loan-table-link"
    >
      <Icon name="table" size={18} color={colors.accent} />
      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
        {t('loans.amortizationRow')}
      </Text>
      <Icon name="chevron-right" size={16} color={colors.textTertiary} />
    </Pressable>
  );
}

function PaidOff({ table, onArchive }: { table: LoanTable; onArchive: () => void }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t } = useT();
  return (
    <>
      <View style={[styles.paidOff, { backgroundColor: colors.accentSoft }]} testID="loan-paid-off">
        <Icon name="party-popper" size={32} color={colors.accent} />
        <Text accessibilityRole="header" style={[typography.title, { color: colors.accent }]}>
          {t('loans.paidOffTitle')}
        </Text>
        <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
          {t('loans.paidOffTotals', {
            interest: formatAmount(table.interestPaid, 'negativeOnly'),
            vat: formatAmount(table.vatPaid, 'negativeOnly'),
          })}
        </Text>
        <View style={styles.wide}>
          <Button
            label={t('loans.archiveLoan')}
            icon="archive"
            onPress={onArchive}
            testID="loan-archive"
          />
        </View>
      </View>
      <Notice text={t('loans.archiveNote')} />
    </>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: spacing.xl,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  remaining: {
    gap: spacing.sm,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: 8,
    borderRadius: 4,
  },
  nextHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  bar: {
    flexDirection: 'row',
    gap: 2,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  legendItem: {
    gap: 2,
  },
  legendHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  pressed: {
    opacity: 0.6,
  },
  paidOff: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.field,
  },
  center: {
    textAlign: 'center',
  },
  wide: {
    alignSelf: 'stretch',
  },
});
