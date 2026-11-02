import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { useServices } from '@/di';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { EmptyState, ListDivider, Surface, spacing, typography, useTheme } from '@/ui';

import { useEntryActions } from '../hooks/use-entry-actions';
import { useLedgerDay } from '../hooks/use-ledger-day';
import { EntryRow } from './entry-row';

/** Flow 2 C: the selected day's entries, newest first, with empty and first-use states. */
export function DayList() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const { day, isToday } = useLedgerDay();
  const entries = useObservable(services.ledger.dayEntries(day));
  const lastUsed = useObservable(services.ledger.lastUsedAccountId());
  const { open, menu, duplicate, remove } = useEntryActions();
  if (!entries) return null;

  const firstUse = lastUsed === null && entries.length === 0;
  const scheduled = entries.filter((e) => e.status === 'scheduled').length;

  return (
    <Surface padded={false} testID="day-list">
      <View style={styles.header} accessible accessibilityRole="header">
        <Text style={[typography.headline, styles.day, { color: colors.textPrimary }]}>
          {isToday ? t('ledger.today') : formatShortDay(day, language)}
        </Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {firstUse
            ? t('ledger.noEntriesYet')
            : scheduled > 0
              ? t('ledger.entriesScheduled', {
                  entries: t('ledger.entries', { count: entries.length }),
                  count: scheduled,
                })
              : t('ledger.entries', { count: entries.length })}
        </Text>
      </View>
      {entries.length === 0 ? (
        firstUse ? (
          <EmptyState
            icon="receipt-text"
            title={t('ledger.noEntriesYet')}
            message={t('ledger.firstEntryHint')}
            testID="first-use"
          />
        ) : (
          <EmptyState icon="calendar-x" title={t('ledger.emptyDay')} testID="empty-day" />
        )
      ) : (
        entries.map((entry, index) => (
          <Animated.View
            key={entry.id}
            entering={FadeIn}
            exiting={FadeOut}
            layout={LinearTransition}
          >
            {index > 0 && <ListDivider />}
            <EntryRow
              entry={entry}
              onOpen={open}
              onMenu={menu}
              onDuplicate={duplicate}
              onDelete={remove}
            />
          </Animated.View>
        ))
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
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
  day: {
    fontSize: 15,
  },
});
