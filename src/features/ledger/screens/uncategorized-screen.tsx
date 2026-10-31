import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ledger';
import { localDate } from '@/domain/time';
import { formatShortDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  Button,
  EmptyState,
  ListDivider,
  Surface,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { EntryRow } from '../components/entry-row';
import { useBulkDraft } from '../state/bulk-store';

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
  const kind = type === 'income' ? 'income' : 'expense';
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const chosen = useBulkDraft((s) => s.category);

  // Set category: the sheet writes the choice to the bulk draft; apply it to the selection.
  useEffect(() => {
    if (!chosen) return;
    useBulkDraft.setState({ category: null });
    const ids = [...selected];
    if (ids.length === 0) return;
    void services.setEntriesCategory(ids, chosen.id).then((originals) => {
      setSelecting(false);
      setSelected(new Set());
      toast.show({
        message: t('categories.moved', { count: originals.length, name: chosen.name }),
        action: {
          label: t('quickAdd.undo'),
          onPress: () => void services.restoreEntries(originals),
        },
      });
    });
  }, [chosen, selected, services, t, toast]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setCategory = () => {
    useBulkDraft.setState({ kind, category: null });
    router.push({ pathname: '/pick-category', params: { draft: 'bulk' } });
  };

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
      {entries.length > 0 && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            onPress={() => {
              setSelecting(!selecting);
              setSelected(new Set());
            }}
          >
            {selecting ? t('edit.cancel') : t('categories.select')}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
      {selecting && (
        <Button
          label={
            selected.size > 0
              ? t('categories.setCategory', { count: selected.size })
              : t('categories.setCategoryNone')
          }
          icon="tag"
          disabled={selected.size === 0}
          onPress={setCategory}
          testID="set-category"
        />
      )}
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
                    selection={
                      selecting
                        ? { selected: selected.has(entry.id), onToggle: () => toggle(entry.id) }
                        : undefined
                    }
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
