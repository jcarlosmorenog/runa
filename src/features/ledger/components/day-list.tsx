import { router } from 'expo-router';
import { ActionSheetIOS, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { EmptyState, ListDivider, Surface, spacing, typography, useTheme, useToast } from '@/ui';

import { useLedgerDay } from '../hooks/use-ledger-day';
import { EntryRow } from './entry-row';

/** Flow 2 C: the selected day's entries, newest first, with empty and first-use states. */
export function DayList() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const toast = useToast();
  const { day, isToday } = useLedgerDay();
  const entries = useObservable(services.ledger.dayEntries(day));
  const lastUsed = useObservable(services.ledger.lastUsedAccountId());
  if (!entries) return null;

  const firstUse = lastUsed === null && entries.length === 0;

  const open = (entry: DayEntry) =>
    router.push({ pathname: '/entry/[id]', params: { id: entry.id } });

  const duplicate = async (entry: DayEntry) => {
    await services.duplicateTransaction(entry.id);
    toast.show({ message: t('edit.duplicated') });
  };

  // Long press: Edit · Duplicate to today · Delete (Flow 2 C).
  const menu = (entry: DayEntry) =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [
          t('edit.menuEdit'),
          t('edit.menuDuplicate'),
          t('ledger.delete'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0) open(entry);
        if (index === 1) void duplicate(entry);
        if (index === 2) void remove(entry);
      },
    );

  const remove = async (entry: DayEntry) => {
    await services.deleteEntry(entry.id);
    toast.show({
      message: t('ledger.deleted'),
      icon: 'trash',
      action: { label: t('quickAdd.undo'), onPress: () => void services.restoreEntry(entry.id) },
    });
  };

  return (
    <Surface padded={false} testID="day-list">
      <View style={styles.header} accessible accessibilityRole="header">
        <Text style={[typography.headline, styles.day, { color: colors.textPrimary }]}>
          {isToday ? t('ledger.today') : formatShortDay(day, language)}
        </Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {firstUse ? t('ledger.noEntriesYet') : t('ledger.entries', { count: entries.length })}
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
