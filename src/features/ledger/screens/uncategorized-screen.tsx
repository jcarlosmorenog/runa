import { router, useLocalSearchParams } from 'expo-router';
import { Fragment } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ledger';
import { localDate } from '@/domain/time';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { EmptyState, ListDivider, Surface, spacing, typography, useTheme, useToast } from '@/ui';

import { EntryRow } from '../components/entry-row';

/** Flow 7 F: entries whose category was deleted, by day, newest first. Tap → Edit sheet. */
export function UncategorizedScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const toast = useToast();
  const { type } = useLocalSearchParams<{ type?: 'expense' | 'income' }>();
  const entries =
    useObservable(services.ledger.uncategorized(type === 'income' ? 'income' : 'expense')) ?? [];
  const calendar = services.calendar;

  const days = new Map<string, DayEntry[]>();
  for (const entry of entries) {
    const day = localDateOf(entry.occurredAt);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  const open = (entry: DayEntry) =>
    router.push({ pathname: '/entry/[id]', params: { id: entry.id } });
  const remove = async (entry: DayEntry) => {
    await services.deleteEntry(entry.id);
    toast.show({
      message: t('ledger.deleted'),
      icon: 'trash',
      action: { label: t('quickAdd.undo'), onPress: () => void services.restoreEntry(entry.id) },
    });
  };
  const duplicate = async (entry: DayEntry) => {
    await services.duplicateTransaction(entry.id);
    toast.show({ message: t('edit.duplicated') });
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="uncategorized"
    >
      {entries.length === 0 ? (
        <EmptyState icon="circle-check" title={t('categories.nothingUncategorized')} />
      ) : (
        [...days].map(([day, list]) => (
          <Fragment key={day}>
            <Text
              accessibilityRole="header"
              style={[typography.headline, { color: colors.textPrimary }]}
            >
              {day === calendar.today()
                ? t('ledger.today')
                : formatShortDay(localDate(day), language)}
            </Text>
            <Surface padded={false}>
              {list.map((entry, index) => (
                <Fragment key={entry.id}>
                  {index > 0 && <ListDivider />}
                  <EntryRow
                    entry={entry}
                    onOpen={open}
                    onMenu={open}
                    onDuplicate={duplicate}
                    onDelete={remove}
                  />
                </Fragment>
              ))}
            </Surface>
          </Fragment>
        ))
      )}
    </ScrollView>
  );
}

function localDateOf(instant: number): string {
  const at = new Date(instant);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 4,
  },
});
