import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Statement } from '@/domain/finance';
import type { DayEntry } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { ListDivider, Surface, spacing, typography, useTheme } from '@/ui';

import { useEntryActions } from '../hooks/use-entry-actions';
import { EntryRow } from './entry-row';

const isPayment = (entry: DayEntry, accountId: string) => entry.toAccount?.id === accountId;

/** Flow 5 D · Statement detail: the payments toward one statement, then its charges. */
export function StatementEntries({
  accountId,
  statement,
}: {
  accountId: string;
  statement: Statement;
}) {
  const services = useServices();
  const actions = useEntryActions();
  const { t } = useT();
  const entries = useObservable(services.ledger.accountEntries(accountId));
  if (!entries) return null;

  const counted = entries.filter((e) => e.status !== 'scheduled' && e.kind !== 'adjustment');
  const payments = counted.filter(
    (e) =>
      isPayment(e, accountId) &&
      e.occurredOn > statement.closedOn &&
      e.occurredOn <= statement.paymentsThrough,
  );
  const charges = counted.filter(
    (e) =>
      !isPayment(e, accountId) &&
      e.occurredOn >= statement.opensOn &&
      e.occurredOn <= statement.closedOn,
  );

  const section = (title: string, list: DayEntry[], empty: string, testID: string) => (
    <Surface padded={false} testID={testID}>
      <Header title={title} count={String(list.length)} />
      {list.length === 0 ? (
        <Empty text={empty} />
      ) : (
        list.map((entry, index) => (
          <Fragment key={entry.id}>
            {index > 0 && <ListDivider />}
            <EntryRow
              entry={entry}
              onOpen={actions.open}
              onMenu={actions.menu}
              onDuplicate={actions.duplicate}
              onDelete={actions.remove}
            />
          </Fragment>
        ))
      )}
    </Surface>
  );

  return (
    <View style={styles.sections}>
      {section(t('cards.payments'), payments, t('cards.noPayments'), 'statement-payments')}
      {section(t('cards.charges'), charges, t('cards.noCharges'), 'statement-charges')}
    </View>
  );
}

function Header({ title, count }: { title: string; count: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header} accessible accessibilityRole="header">
      <Text style={[typography.headline, styles.title, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>{count}</Text>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[typography.subhead, styles.empty, { color: colors.textSecondary }]}>{text}</Text>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    fontSize: 15,
  },
  empty: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.xxl,
  },
});
