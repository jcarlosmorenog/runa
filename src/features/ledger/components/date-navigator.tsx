import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatDay, formatWeekday } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { Icon, MIN_TOUCH_TARGET, spacing, typography, useTheme } from '@/ui';

import { useLedgerDay } from '../hooks/use-ledger-day';

/** ‹ date › with the weekday; a Today pill when away from today. The calendar sheet comes later. */
export function DateNavigator() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { day, isToday, previous, next, backToToday } = useLedgerDay();
  const weekday = formatWeekday(day, language);

  return (
    <View style={styles.row}>
      <View style={styles.side}>
        <RoundButton
          icon="chevron-left"
          label={t('ledger.previousDay')}
          onPress={previous}
          testID="previous-day"
        />
      </View>
      <View style={styles.center} accessible accessibilityRole="header">
        <Text style={[typography.headline, { color: colors.textPrimary }]} testID="ledger-day">
          {formatDay(day, language)}
        </Text>
        <Text
          style={[typography.subhead, { color: isToday ? colors.accent : colors.textSecondary }]}
        >
          {isToday ? t('ledger.weekdayToday', { weekday }) : weekday}
        </Text>
      </View>
      <View style={[styles.side, styles.right]}>
        {!isToday && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('ledger.backToToday')}
            onPress={backToToday}
            testID="back-to-today"
            style={[styles.todayPill, { backgroundColor: colors.accentSoft }]}
          >
            <Icon name="undo-2" size={15} color={colors.accent} />
            <Text style={[styles.todayLabel, { color: colors.accent }]}>{t('ledger.today')}</Text>
          </Pressable>
        )}
        <RoundButton
          icon="chevron-right"
          label={t('ledger.nextDay')}
          onPress={next}
          testID="next-day"
        />
      </View>
    </View>
  );
}

type RoundButtonProps = {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  onPress: () => void;
  testID: string;
};

function RoundButton({ icon, label, onPress, testID }: RoundButtonProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={(MIN_TOUCH_TARGET - 36) / 2}
      onPress={onPress}
      testID={testID}
      style={[styles.round, { backgroundColor: colors.surface }]}
    >
      <Icon name={icon} size={22} color={colors.textPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
  },
  side: {
    width: 112,
    flexDirection: 'row',
    alignItems: 'center',
  },
  right: {
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 36,
    paddingHorizontal: spacing.xl,
    borderRadius: 18,
  },
  todayLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
});
