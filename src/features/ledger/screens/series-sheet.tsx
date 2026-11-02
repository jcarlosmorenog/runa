import { router, useLocalSearchParams } from 'expo-router';
import { ActionSheetIOS, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useServices } from '@/di';
import { dueState, seriesProgress } from '@/domain/schedules';
import { DUE_TONE, dueBadge } from '@/shared/due-copy';
import { formatDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { repeatLabel } from '@/shared/repeat-copy';
import {
  AmountText,
  Badge,
  Button,
  HeaderButton,
  ListDivider,
  ListRow,
  SectionLabel,
  Surface,
  ToastProvider,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { rowParts } from '../components/entry-row';
import { useSeries } from '../hooks/use-series';

/**
 * Flow 4 F: one series. What it records, where it stands (Monthly on the 15th · 5 of 12 left), the
 * next one (opens Confirm), its history, and Edit · End · Delete series.
 */
export function SeriesSheet() {
  return (
    // Its own toasts: the Ledger's would show behind this sheet.
    <ToastProvider bottomOffset={spacing.md}>
      <SeriesContent />
    </ToastProvider>
  );
}

function SeriesContent() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const series = useSeries(id);
  const today = services.calendar.today();
  // From the Settings stack it presents full screen; as a sheet the inset is 0.
  const { top } = useSafeAreaInsets();

  const header = (
    <View
      style={[styles.header, { backgroundColor: colors.surface, paddingTop: top + spacing.md }]}
    >
      <HeaderButton label={t('pickers.done')} onPress={() => router.back()} testID="series-done" />
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[styles.title, { color: colors.textPrimary }]}
      >
        {t('recurring.title')}
      </Text>
      <View style={styles.spacer} />
    </View>
  );
  if (!series || series.entries.length === 0) return header;

  const { schedule, entries } = series;
  const progress = seriesProgress(schedule, entries, null);
  const next = entries.find((e) => e.status === 'scheduled') ?? null;
  const look = next ?? entries[entries.length - 1]!;
  const row = rowParts(look, t);
  const history = entries.filter((e) => e.status !== 'scheduled').reverse();
  const cadence = repeatLabel(t, language, schedule.recurrence, schedule.startOn);
  // A loan's payments are planned by the loan: read-only here (Flow 4 design decisions).
  const loanName = schedule.loanAccountId ? (look.toAccount?.name ?? '') : null;
  const standing =
    progress.left === null || progress.total === null
      ? t('recurring.progressNoEnd', { cadence })
      : progress.left === 0
        ? t('recurring.over', { cadence })
        : t('recurring.progress', { cadence, left: progress.left, total: progress.total });

  function end() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('recurring.endTitle'),
        message: t('recurring.endMessage'),
        options: [t('recurring.end'), t('edit.cancel')],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => {
        if (index !== 0) return;
        void services.endSeries(schedule.id).then((undo) =>
          toast.show({
            message: t('recurring.endedToast'),
            action: undo
              ? { label: t('quickAdd.undo'), onPress: () => void services.restoreSeries(undo) }
              : undefined,
          }),
        );
      },
    );
  }

  function remove() {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('recurring.deleteTitle'),
        message: t('recurring.deleteMessage'),
        options: [t('recurring.delete'), t('edit.cancel')],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => {
        if (index !== 0) return;
        void services.deleteFutureOfSeries(schedule.id).then(() => {
          router.back();
          toast.show({ message: t('recurring.deletedToast'), icon: 'trash' });
        });
      },
    );
  }

  return (
    <>
      {header}
      <ScrollView
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        testID="series-sheet"
      >
        <Surface style={styles.hero}>
          {row.leading}
          <Text style={[typography.headline, { color: colors.textPrimary }]}>{row.title}</Text>
          <AmountText
            value={look.amount}
            size="hero"
            colored={!look.toAccount}
            sign={look.toAccount ? 'negativeOnly' : 'exceptZero'}
            code="after"
          />
          <Text
            style={[typography.subhead, { color: colors.textSecondary }]}
            testID="series-standing"
          >
            {standing}
          </Text>
        </Surface>

        {next && (
          <View>
            <SectionLabel>{t('recurring.nextCard')}</SectionLabel>
            <Surface padded={false}>
              <ListRow
                title={formatDay(next.occurredOn, language)}
                subtitle={row.route}
                badges={
                  <Badge
                    label={dueBadge(t, dueState(next.occurredOn, today))}
                    tone={DUE_TONE[dueState(next.occurredOn, today)]}
                    icon="clock"
                  />
                }
                trailing={
                  <AmountText
                    value={next.amount}
                    code="below"
                    colored={!next.toAccount}
                    sign={next.toAccount ? 'negativeOnly' : 'exceptZero'}
                  />
                }
                // Replaces this sheet rather than stacking a second modal on it.
                onPress={() => router.replace({ pathname: '/confirm', params: { id: next.id } })}
                testID="series-next"
              />
            </Surface>
          </View>
        )}

        <View>
          <SectionLabel>{t('recurring.history')}</SectionLabel>
          <Surface padded={false}>
            {history.length === 0 ? (
              <Text style={[typography.subhead, styles.empty, { color: colors.textTertiary }]}>
                {t('recurring.noHistory')}
              </Text>
            ) : (
              history.map((entry, index) => (
                <View key={entry.id}>
                  {index > 0 && <ListDivider inset={spacing.gutter} />}
                  <ListRow
                    title={formatDay(entry.occurredOn, language)}
                    subtitle={t(
                      entry.status === 'void' ? 'recurring.skipped' : 'recurring.confirmed',
                    )}
                    trailing={
                      entry.status === 'void' ? undefined : (
                        <AmountText
                          value={entry.amount}
                          colored={!entry.toAccount}
                          sign={entry.toAccount ? 'negativeOnly' : 'exceptZero'}
                        />
                      )
                    }
                    testID={`series-history-${entry.seq}`}
                  />
                </View>
              ))
            )}
          </Surface>
        </View>

        {loanName !== null && schedule.loanAccountId && (
          <Surface padded={false}>
            <ListRow
              title={t('loans.managedBy', { name: loanName })}
              subtitle={t('loans.openLoan', { name: loanName })}
              onPress={() => {
                router.back();
                router.push({
                  pathname: '/accounts/[id]',
                  params: { id: schedule.loanAccountId! },
                });
              }}
              testID="series-loan"
            />
          </Surface>
        )}

        {loanName === null && (
          <View style={styles.actions}>
            {next && (
              <Button
                label={t('recurring.editSeries')}
                icon="pencil"
                variant="secondary"
                onPress={() =>
                  router.replace({
                    pathname: '/entry/[id]',
                    params: { id: next.id, mode: 'series' },
                  })
                }
                testID="series-edit"
              />
            )}
            {progress.left !== 0 && (
              <Button
                label={t('recurring.endSeries')}
                variant="secondary"
                onPress={end}
                testID="series-end"
              />
            )}
            <Button
              label={t('recurring.deleteSeries')}
              icon="trash"
              variant="danger"
              onPress={remove}
              testID="series-delete"
            />
          </View>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.gutter,
  },
  title: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.md,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 3,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.gutter,
  },
  empty: {
    padding: spacing.gutter,
  },
  actions: {
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
});
