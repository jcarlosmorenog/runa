import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { shiftMonth } from '@/domain/insights';
import { type LocalDate, firstOfMonth } from '@/domain/time';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AppHeader,
  HiddenAmountsBanner,
  Icon,
  SegmentedControl,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { AssetsCard, DebtCard } from '../components/assets-debt-cards';
import { ByCategoryCard } from '../components/by-category-card';
import { MonthHeader } from '../components/month-header';
import { NetWorthCard } from '../components/net-worth-card';
import { ThisMonthCard } from '../components/this-month-card';
import { UpcomingCard } from '../components/upcoming-card';
import { useInsightsStore } from '../state/insights-store';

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
  const chosen = useInsightsStore((s) => s.month);
  const month = chosen ?? current;
  const setMonth = (next: LocalDate) =>
    useInsightsStore.getState().setMonth(next === current ? null : next);
  const original = useObservable(services.settings.setting('insightsCurrency')) === 'original';
  const view = useObservable(services.ledger.insights(month, today));
  const canGoBack = !!view?.firstMonth && month > view.firstMonth;
  const isCurrent = month === current;

  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content} testID="insights">
        <View style={styles.titleRow}>
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, styles.flex, { color: colors.textPrimary }]}
          >
            {t('insights.title')}
          </Text>
          {/* Flow 8 E: MXN (everything converted) or Original (each currency), remembered. */}
          <View style={styles.mode}>
            <SegmentedControl
              options={[
                { value: 'base', label: view?.netWorth.total.currency ?? 'MXN' },
                { value: 'original', label: t('insights.original') },
              ]}
              value={original ? 'original' : 'base'}
              onChange={(mode: 'base' | 'original') => void services.setInsightsCurrency(mode)}
              testID="insights-mode"
            />
          </View>
        </View>
        <MonthHeader
          month={month}
          view={view}
          canGoBack={canGoBack}
          canGoForward={!isCurrent}
          onBack={() => setMonth(shiftMonth(month, -1))}
          onForward={() => setMonth(shiftMonth(month, 1))}
          onPick={() => router.push('/insights/months')}
        />
        <HiddenAmountsBanner />
        {view && (
          <>
            <NetWorthCard view={view} original={original} />
            <AssetsCard view={view} original={original} />
            <DebtCard view={view} original={original} />
            <ThisMonthCard view={view} original={original} />
            <ByCategoryCard view={view} original={original} />
            {view.upcoming && <UpcomingCard upcoming={view.upcoming} today={today} />}
            {/* Flow 8 F · Offline / missing rate. */}
            {!original && (view.netWorth.approximate || view.totals.approximate) && (
              <Text
                style={[typography.subhead, styles.footnote, { color: colors.textSecondary }]}
                testID="insights-approximate"
              >
                ≈ {t('insights.approximate')}
              </Text>
            )}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  mode: {
    width: 170,
  },
  footnote: {
    textAlign: 'center',
  },
  flex: {
    flex: 1,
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
