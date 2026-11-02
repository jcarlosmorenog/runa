import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { SeriesView } from '@/domain/ports';
import { seriesProgress } from '@/domain/schedules';
import { formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { repeatBadge } from '@/shared/repeat-copy';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  EmptyState,
  Icon,
  ListDivider,
  ListRow,
  MIN_TOUCH_TARGET,
  SectionLabel,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { rowParts } from '../components/entry-row';

/** Flow 4 F: every repeating entry (Settings → General → Recurring). Ended ones fold away. */
export function RecurringScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const { ledger } = useServices();
  const all = useObservable(ledger.allSeries());
  const [showEnded, setShowEnded] = useState(false);
  if (!all) return null;

  const rows = all
    .filter((s) => s.entries.length > 0)
    .map((s) => ({ view: s, progress: seriesProgress(s.schedule, s.entries, null) }));
  const active = rows.filter((r) => r.progress.left !== 0);
  const ended = rows.filter((r) => r.progress.left === 0);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="recurring"
    >
      {rows.length === 0 ? (
        <EmptyState icon="repeat" title={t('recurring.empty')} testID="recurring-empty" />
      ) : (
        <>
          {active.length > 0 && (
            <>
              <SectionLabel>{t('recurring.active')}</SectionLabel>
              <Surface padded={false}>
                {active.map((r, index) => (
                  <View key={r.view.schedule.id}>
                    {index > 0 && <ListDivider />}
                    <SeriesRow view={r.view} progress={r.progress} />
                  </View>
                ))}
              </Surface>
            </>
          )}
          {ended.length > 0 && (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showEnded }}
                onPress={() => setShowEnded((open) => !open)}
                style={styles.endedToggle}
                testID="recurring-ended"
              >
                <Text style={[typography.label, { color: colors.textSecondary }]}>
                  {t('recurring.endedCount', { count: ended.length })}
                </Text>
                <Icon
                  name={showEnded ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textSecondary}
                />
              </Pressable>
              {showEnded && (
                <Surface padded={false}>
                  {ended.map((r, index) => (
                    <View key={r.view.schedule.id}>
                      {index > 0 && <ListDivider />}
                      <SeriesRow view={r.view} progress={r.progress} />
                    </View>
                  ))}
                </Surface>
              )}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

type SeriesRowProps = {
  view: SeriesView;
  progress: ReturnType<typeof seriesProgress>;
};

/** Rent · Monthly · next 15 Nov · amount (≈ when it changes) · 5 left. */
function SeriesRow({ view, progress }: SeriesRowProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  // The look of what it records now: the next one, or the last one once it has ended.
  const look =
    view.entries.find((e) => e.status === 'scheduled') ?? view.entries[view.entries.length - 1]!;
  const row = rowParts(look, t);
  const cadence = repeatBadge(t, view.schedule.recurrence);
  const left =
    progress.left === null ? t('recurring.noEnd') : t('recurring.left', { count: progress.left });
  const subtitle = progress.next
    ? t('recurring.next', { cadence, date: formatDayMonth(progress.next, language) })
    : t('recurring.over', { cadence });
  return (
    <ListRow
      title={row.title}
      subtitle={subtitle}
      leading={row.leading}
      trailing={
        <View style={styles.trailing}>
          <View style={styles.amount}>
            {view.schedule.amountVaries && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>≈</Text>
            )}
            <AmountText
              value={look.amount}
              colored={!look.toAccount}
              sign={look.toAccount ? 'negativeOnly' : 'exceptZero'}
            />
          </View>
          {progress.left !== 0 && (
            <Text style={[typography.subhead, { color: colors.textTertiary }]}>{left}</Text>
          )}
        </View>
      }
      accessibilityLabel={[row.title, subtitle, progress.left !== 0 && left]
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push({ pathname: '/series/[id]', params: { id: view.schedule.id } })}
      testID={`series-${view.schedule.id}`}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.gutter * 4,
  },
  trailing: {
    alignItems: 'flex-end',
    gap: 2,
  },
  amount: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  endedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: MIN_TOUCH_TARGET,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
  },
});
