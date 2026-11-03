import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Directions, Gesture, GestureDetector } from 'react-native-gesture-handler';

import type { InsightsView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { formatDayRange, formatMonthLong } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { Icon, typography, useTheme } from '@/ui';

type MonthHeaderProps = {
  month: LocalDate;
  view: InsightsView | undefined;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  /** Tap on the month: the month list (Flow 8 B). */
  onPick: () => void;
};

/** Flow 8 B: ‹ October 2026 › with "1 – 19 Oct · today" or "1 – 30 Sep · full month". */
export function MonthHeader({
  month,
  view,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onPick,
}: MonthHeaderProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const range = view ? formatDayRange(view.period.from, view.period.to, language) : '';
  const tag = !view
    ? ''
    : view.firstMonth === view.period.from
      ? t('insights.firstMonthTag')
      : view.isCurrent
        ? t('insights.today')
        : t('insights.fullMonth');
  // Swipe left / right on the header also changes month (Flow 8 B).
  const swipe = Gesture.Race(
    Gesture.Fling()
      .direction(Directions.LEFT)
      .runOnJS(true)
      .onEnd(() => canGoForward && onForward()),
    Gesture.Fling()
      .direction(Directions.RIGHT)
      .runOnJS(true)
      .onEnd(() => canGoBack && onBack()),
  );
  return (
    <GestureDetector gesture={swipe}>
      <View style={styles.row}>
        <Arrow
          icon="chevron-left"
          label={t('insights.previousMonth')}
          enabled={canGoBack}
          onPress={onBack}
          testID="insights-prev"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t('insights.pickMonth')}
          onPress={onPick}
          style={styles.center}
          testID="insights-month-pick"
        >
          <Text
            accessibilityRole="header"
            style={[typography.headline, { color: colors.textPrimary }]}
            testID="insights-month"
          >
            {formatMonthLong(month, language)}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {range} · {tag}
          </Text>
        </Pressable>
        <Arrow
          icon="chevron-right"
          label={t('insights.nextMonth')}
          enabled={canGoForward}
          onPress={onForward}
          testID="insights-next"
        />
      </View>
    </GestureDetector>
  );
}

function Arrow({
  icon,
  label,
  enabled,
  onPress,
  testID,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  enabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      hitSlop={8}
      style={[styles.arrow, { backgroundColor: colors.surface, opacity: enabled ? 1 : 0.35 }]}
      testID={testID}
    >
      <Icon name={icon} size={20} color={colors.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 40,
    borderRadius: 20,
  },
});
