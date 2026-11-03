import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { shiftMonth } from '@/domain/insights';
import { firstOfMonth } from '@/domain/time';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { AppHeader, HiddenAmountsBanner, Icon, radius, spacing, typography, useTheme } from '@/ui';

import { AssetsCard, DebtCard } from '../components/assets-debt-cards';
import { ByCategoryCard } from '../components/by-category-card';
import { MonthHeader } from '../components/month-header';
import { NetWorthCard } from '../components/net-worth-card';
import { ThisMonthCard } from '../components/this-month-card';
import { UpcomingCard } from '../components/upcoming-card';

/**
 * Flow 8 A: one scrolling page per month — Net worth, Assets, Debt, This month, By category and,
 * for the current month, Upcoming. Past months read as of their last day; never before the first.
 */
export function InsightsScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const current = firstOfMonth(today);
  const [month, setMonth] = useState(current);
  const view = useObservable(services.ledger.insights(month, today));
  const canGoBack = !!view?.firstMonth && month > view.firstMonth;
  const isCurrent = month === current;

  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content} testID="insights">
        <Text
          accessibilityRole="header"
          style={[typography.largeTitle, { color: colors.textPrimary }]}
        >
          {t('insights.title')}
        </Text>
        <MonthHeader
          month={month}
          view={view}
          canGoBack={canGoBack}
          canGoForward={!isCurrent}
          onBack={() => setMonth(shiftMonth(month, -1))}
          onForward={() => setMonth(shiftMonth(month, 1))}
        />
        <HiddenAmountsBanner />
        {view && (
          <>
            <NetWorthCard view={view} />
            <AssetsCard view={view} />
            <DebtCard view={view} />
            <ThisMonthCard view={view} />
            <ByCategoryCard view={view} />
            {view.upcoming && <UpcomingCard upcoming={view.upcoming} today={today} />}
          </>
        )}
      </ScrollView>
      {!isCurrent && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setMonth(current)}
          style={[styles.pill, { backgroundColor: colors.textPrimary }]}
          testID="insights-back-to-current"
        >
          <Icon name="calendar" size={14} color={colors.screenBg} />
          <Text style={[typography.badge, { color: colors.screenBg }]}>
            {t('insights.thisMonthPill')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingBottom: 96,
  },
  pill: {
    position: 'absolute',
    bottom: spacing.lg,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
});
