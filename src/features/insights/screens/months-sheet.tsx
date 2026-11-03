import { router } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { useServices } from '@/di';
import { shiftMonth } from '@/domain/insights';
import { firstOfMonth } from '@/domain/time';
import { formatMonthLong } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Icon, ListDivider, Surface, spacing, typography, useTheme } from '@/ui';

import { useInsightsStore } from '../state/insights-store';

/** Flow 8 B · month picker: every month from the first entry to now, newest first. */
export function MonthsSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const current = firstOfMonth(today);
  const view = useObservable(services.ledger.insights(current, today));
  const chosen = useInsightsStore((s) => s.month) ?? current;
  const months = [current];
  const first = view?.firstMonth ?? current;
  while (months[months.length - 1]! > first)
    months.push(shiftMonth(months[months.length - 1]!, -1));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
      testID="insights-months"
    >
      <Surface padded={false}>
        {months.map((month, index) => (
          <Fragment key={month}>
            {index > 0 && <ListDivider />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: month === chosen }}
              onPress={() => {
                useInsightsStore.getState().setMonth(month === current ? null : month);
                router.back();
              }}
              style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fieldBg }]}
              testID={`insights-month-${month}`}
            >
              <Text
                style={[
                  typography.body,
                  styles.flex,
                  { color: month === chosen ? colors.accent : colors.textPrimary },
                ]}
              >
                {formatMonthLong(month, language)}
              </Text>
              {month === chosen && <Icon name="check" size={18} color={colors.accent} />}
            </Pressable>
          </Fragment>
        ))}
      </Surface>
      <Text style={[typography.subhead, styles.hint, { color: colors.textSecondary }]}>
        {t('insights.swipeHint')}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.gutter,
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  flex: {
    flex: 1,
  },
  hint: {
    textAlign: 'center',
  },
});
