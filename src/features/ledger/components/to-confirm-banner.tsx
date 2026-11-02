import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { Icon, MIN_TOUCH_TARGET, radius, spacing, typography, useTheme } from '@/ui';

/**
 * Flow 4 A: under quick add while anything is due, on whatever day is shown. Red when something
 * is overdue: 3 due · 1 overdue · Review. Opens the To confirm list.
 */
export function ToConfirmBanner() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const due = useObservable(services.ledger.dueEntries(today));
  if (!due || due.length === 0) return null;

  const overdue = due.filter((e) => e.occurredOn < today).length;
  const text =
    overdue > 0
      ? t('review.bannerOverdue', { due: due.length, count: overdue })
      : t('review.banner', { count: due.length });
  const tint = overdue > 0 ? colors.expense : colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}, ${t('review.review')}`}
      onPress={() => router.push('/review')}
      testID="to-confirm-banner"
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: overdue > 0 ? colors.expenseSoft : colors.accentSoft },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={overdue > 0 ? 'circle-alert' : 'clock'} size={18} color={tint} />
      <Text style={[typography.subhead, styles.text, { color: colors.textPrimary }]}>{text}</Text>
      <View style={styles.review}>
        <Text style={[styles.reviewLabel, { color: tint }]}>{t('review.review')}</Text>
        <Icon name="chevron-right" size={16} color={tint} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH_TARGET + 4,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.field,
  },
  text: {
    flex: 1,
    fontWeight: '600',
  },
  review: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  reviewLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
});
