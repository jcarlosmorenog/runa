import { Pressable, StyleSheet, Text, View } from 'react-native';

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
};

/** Flow 8 B: ‹ October 2026 › with "1 – 19 Oct · today" or "1 – 30 Sep · full month". */
export function MonthHeader({
  month,
  view,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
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
  return (
    <View style={styles.row}>
      <Arrow
        icon="chevron-left"
        label={t('insights.previousMonth')}
        enabled={canGoBack}
        onPress={onBack}
        testID="insights-prev"
      />
      <View style={styles.center}>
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
      </View>
      <Arrow
        icon="chevron-right"
        label={t('insights.nextMonth')}
        enabled={canGoForward}
        onPress={onForward}
        testID="insights-next"
      />
    </View>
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
