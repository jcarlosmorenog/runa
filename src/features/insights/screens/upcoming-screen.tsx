import { ScrollView, StyleSheet, View } from 'react-native';

import { useServices } from '@/di';
import type { UpcomingItem } from '@/domain/insights';
import { type LocalDate, weekStart } from '@/domain/time';
import { formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { ListDivider, SectionLabel, Surface, spacing, useTheme } from '@/ui';

import { UpcomingRow, rowKey } from '../components/upcoming-card';

/** Flow 8 D · See all: every item of the next 30 days, grouped by week (overdue in the first). */
export function UpcomingScreen() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const view = useObservable(services.ledger.insights(today, today));
  if (!view?.upcoming) return null;
  const weeks = new Map<LocalDate, UpcomingItem[]>();
  const thisWeek = weekStart(today);
  for (const item of view.upcoming.items) {
    const week = item.day < thisWeek ? thisWeek : weekStart(item.day);
    weeks.set(week, [...(weeks.get(week) ?? []), item]);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="insights-upcoming-list"
    >
      {[...weeks].map(([week, items]) => (
        <View key={week}>
          <SectionLabel>
            {t('insights.weekOf', { day: formatDayMonth(week, language) })}
          </SectionLabel>
          <Surface>
            {items.map((item, index) => (
              <View key={rowKey(item)}>
                {index > 0 && <ListDivider inset={52} />}
                <UpcomingRow item={item} today={today} />
              </View>
            ))}
          </Surface>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 4,
  },
});
