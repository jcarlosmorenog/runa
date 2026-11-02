import { Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  EmptyState,
  ListDivider,
  SegmentedControl,
  Surface,
  TextField,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useEntryActions } from '../hooks/use-entry-actions';
import { EntryRow } from './entry-row';

type Direction = 'all' | 'in' | 'out';

/** Money came into this account: an income, an adjustment up, or a move that arrived here. */
function isIn(entry: DayEntry, accountId: string) {
  return entry.toAccount ? entry.toAccount.id === accountId : entry.amount.amountMinor > 0;
}

function matches(entry: DayEntry, needle: string) {
  return [entry.description, entry.category?.name, entry.account.name, entry.toAccount?.name]
    .filter(Boolean)
    .some((text) => text!.toLocaleLowerCase().includes(needle));
}

/**
 * Flow 5 C: an account's Upcoming (the next of each series and one-off scheduled entries), then its activity by day with search and
 * an All · In · Out filter. Rows behave as on the Ledger (tap to edit, long press, swipe to delete).
 */
export function AccountActivity({ accountId }: { accountId: string }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const actions = useEntryActions();
  const entries = useObservable(services.ledger.accountEntries(accountId));
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState<Direction>('all');
  if (!entries) return null;

  const today = services.calendar.today();
  const scheduled = entries.filter((e) => e.status === 'scheduled').reverse();
  // Only the next one of each series (a loan has dozens); the count says how many in all.
  const series = new Set<string>();
  const upcoming = scheduled.filter((e) => {
    if (!e.scheduleId) return true;
    if (series.has(e.scheduleId)) return false;
    series.add(e.scheduleId);
    return true;
  });
  const needle = query.trim().toLocaleLowerCase();
  const searching = needle.length > 0 || direction !== 'all';
  const shown = entries.filter(
    (e) =>
      e.status !== 'scheduled' &&
      (!needle || matches(e, needle)) &&
      (direction === 'all' || isIn(e, accountId) === (direction === 'in')),
  );
  const days = new Map<LocalDate, DayEntry[]>();
  for (const entry of shown)
    days.set(entry.occurredOn, [...(days.get(entry.occurredOn) ?? []), entry]);

  const rows = (list: readonly DayEntry[]) =>
    list.map((entry, index) => (
      <Fragment key={entry.id}>
        {index > 0 && <ListDivider />}
        <EntryRow
          entry={entry}
          onOpen={actions.open}
          onMenu={actions.menu}
          onDuplicate={actions.duplicate}
          onDelete={actions.remove}
          accountId={accountId}
        />
      </Fragment>
    ));

  if (entries.length === 0) {
    return (
      <Surface>
        <EmptyState
          icon="receipt-text"
          title={t('accounts.noActivity')}
          message={t('accounts.noActivityHint')}
          testID="account-empty"
        />
      </Surface>
    );
  }

  return (
    <View style={styles.activity} testID="account-activity">
      {upcoming.length > 0 && (
        <Surface padded={false}>
          <Header
            title={t('accounts.upcoming')}
            count={t('accounts.scheduled', { count: scheduled.length })}
          />
          {rows(upcoming)}
        </Surface>
      )}
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('accounts.search')}
        icon="search"
        background="surface"
        maxLength={40}
        testID="account-search"
      />
      <SegmentedControl
        options={[
          { value: 'all', label: t('accounts.all') },
          { value: 'in', label: t('accounts.in') },
          { value: 'out', label: t('accounts.out') },
        ]}
        value={direction}
        onChange={setDirection}
        testID="account-filter"
      />
      {days.size === 0 ? (
        <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
          {t('accounts.noResults')}
        </Text>
      ) : (
        [...days].map(([day, list]) => (
          <Surface key={day} padded={false}>
            <Header
              title={day === today ? t('ledger.today') : formatShortDay(day, language)}
              count={t(searching ? 'accounts.results' : 'ledger.entries', { count: list.length })}
            />
            {rows(list)}
          </Surface>
        ))
      )}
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

const styles = StyleSheet.create({
  activity: {
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    fontSize: 15,
  },
  center: {
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
});
