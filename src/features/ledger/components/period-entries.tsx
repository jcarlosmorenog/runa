import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { EmptyState, ListDivider, Surface, spacing, typography, useTheme } from '@/ui';

import { useEntryActions } from '../hooks/use-entry-actions';
import { EntryRow } from './entry-row';

type PeriodEntriesProps = {
  from: LocalDate;
  to: LocalDate;
  /** Only these categories (a parent and its subcategories). */
  categoryIds?: readonly string[];
  /** Only these kinds (the Income / Expenses / Net tiles). */
  kinds?: readonly ('expense' | 'income')[];
  /** Sections by day (default) or by category. */
  groupBy?: 'day' | 'category';
};

/**
 * Flow 8 C: the posted entries of a period (Insights drill-downs). Rows behave as on the Ledger:
 * tap to edit, long press, swipe to delete.
 */
export function PeriodEntries({
  from,
  to,
  categoryIds,
  kinds,
  groupBy = 'day',
}: PeriodEntriesProps) {
  const { t, language } = useT();
  const services = useServices();
  const actions = useEntryActions();
  const entries = useObservable(services.ledger.periodEntries(from, to));
  if (!entries) return null;
  const today = services.calendar.today();
  const shown = entries.filter(
    (e) =>
      (!categoryIds || (e.category && categoryIds.includes(e.category.id))) &&
      (!kinds || (kinds as readonly string[]).includes(e.kind)),
  );
  if (shown.length === 0) {
    return (
      <Surface>
        <EmptyState
          icon="receipt-text"
          title={t('ledger.noPeriodEntries')}
          testID="period-entries-empty"
        />
      </Surface>
    );
  }

  const sections = new Map<string, { title: string; list: DayEntry[] }>();
  for (const entry of shown) {
    const key = groupBy === 'day' ? entry.occurredOn : (entry.category?.id ?? '');
    const title =
      groupBy === 'category'
        ? (entry.category?.name ?? t('insights.uncategorized'))
        : entry.occurredOn === today
          ? t('ledger.today')
          : formatShortDay(entry.occurredOn, language);
    const section = sections.get(key) ?? { title, list: [] };
    section.list.push(entry);
    sections.set(key, section);
  }

  return (
    <View style={styles.list} testID="period-entries">
      {[...sections].map(([key, { title, list }]) => (
        <Surface key={key || 'none'} padded={false}>
          <Header title={title} count={t('ledger.entries', { count: list.length })} />
          {list.map((entry, index) => (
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
          ))}
        </Surface>
      ))}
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
  list: {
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
});
