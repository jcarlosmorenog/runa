import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useServices } from '@/di';
import type { DayEntry } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';
import { dueLine } from '@/shared/due-copy';
import { spokenAmount } from '@/shared/format';
import { useHideAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  Badge,
  EmptyState,
  Icon,
  ListDivider,
  ListRow,
  MIN_TOUCH_TARGET,
  SectionLabel,
  Surface,
  SwipeAction,
  ToastProvider,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { rowParts } from '../components/entry-row';
import { confirmsInOneTap } from '../hooks/use-entry-actions';
import { useOccurrenceActions } from '../hooks/use-occurrence-actions';

/** The sheet closes itself this long after the last item is handled (Flow 4 A). */
const CLOSE_AFTER_MS = 1000;

type Group = { key: string; entries: DayEntry[] };

/** Same series due several times (app not opened for months) → one group: Rent · 3 due. */
function groupBySeries(entries: readonly DayEntry[]): Group[] {
  const groups: Group[] = [];
  for (const entry of entries) {
    const same = entry.scheduleId && groups.find((g) => g.key === entry.scheduleId);
    if (same) same.entries.push(entry);
    else groups.push({ key: entry.scheduleId ?? entry.id, entries: [entry] });
  }
  return groups;
}

/** Flow 4 A: what's due, overdue first. ✓ confirms in 1 tap, swipe left skips, tap opens Confirm. */
export function ReviewSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const entries = useObservable(services.ledger.dueEntries(today));
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  const caughtUp = entries?.length === 0;

  useEffect(() => {
    if (!caughtUp) return;
    const timer = setTimeout(() => router.back(), CLOSE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [caughtUp]);

  if (!entries) return null;
  const sections = [
    { title: t('review.overdue'), items: entries.filter((e) => e.occurredOn < today) },
    { title: t('review.today'), items: entries.filter((e) => e.occurredOn === today) },
  ].filter((s) => s.items.length > 0);

  return (
    // Its own toasts: the root's would show behind this sheet.
    <ToastProvider bottomOffset={spacing.md}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        testID="review-sheet"
      >
        {caughtUp ? (
          <EmptyState icon="circle-check" title={t('review.caughtUp')} testID="review-done" />
        ) : (
          sections.map((section) => (
            <View key={section.title}>
              <SectionLabel>{section.title}</SectionLabel>
              <Surface padded={false} style={styles.card}>
                {groupBySeries(section.items).map((group, index) => (
                  <View key={group.key}>
                    {index > 0 && <ListDivider />}
                    {group.entries.length > 1 ? (
                      <SeriesGroup
                        group={group}
                        open={expanded.includes(group.key)}
                        onToggle={() =>
                          setExpanded((keys) =>
                            keys.includes(group.key)
                              ? keys.filter((k) => k !== group.key)
                              : [...keys, group.key],
                          )
                        }
                        today={today}
                      />
                    ) : (
                      <ReviewRow entry={group.entries[0]!} today={today} />
                    )}
                  </View>
                ))}
              </Surface>
            </View>
          ))
        )}
      </ScrollView>
    </ToastProvider>
  );
}

type SeriesGroupProps = { group: Group; open: boolean; onToggle: () => void; today: LocalDate };

/** Rent · 3 due, expandable, with Confirm all 3 when every one confirms in 1 tap. */
function SeriesGroup({ group, open, onToggle, today }: SeriesGroupProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const actions = useOccurrenceActions();
  const first = group.entries[0]!;
  const row = rowParts(first, t);
  const count = group.entries.length;
  return (
    <View>
      <ListRow
        title={t('review.group', { title: row.title, count })}
        subtitle={row.route}
        leading={row.leading}
        trailing={
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textTertiary} />
        }
        onPress={onToggle}
        testID={`review-group-${first.seq}`}
      />
      {group.entries.every(confirmsInOneTap) && (
        <Pressable
          accessibilityRole="button"
          onPress={() => void actions.confirmAll(group.entries)}
          testID={`review-confirm-all-${first.seq}`}
          style={({ pressed }) => [
            styles.confirmAll,
            { backgroundColor: colors.accentSoft },
            pressed && styles.pressed,
          ]}
        >
          <Icon name="check" size={16} color={colors.accent} />
          <Text style={[styles.confirmAllLabel, { color: colors.accent }]}>
            {t('review.confirmAll', { count })}
          </Text>
        </Pressable>
      )}
      {open &&
        group.entries.map((entry) => (
          <View key={entry.id}>
            <ListDivider />
            <ReviewRow entry={entry} today={today} />
          </View>
        ))}
    </View>
  );
}

/** A due row: the day-list row plus its due line, ✓ (or Review), and swipe ← Skip. */
function ReviewRow({ entry, today }: { entry: DayEntry; today: LocalDate }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const actions = useOccurrenceActions();
  const hidden = useHideAmounts((s) => s.hidden);
  const row = rowParts(entry, t);
  const overdue = entry.occurredOn < today;
  const line = dueLine(t, language, entry.occurredOn, today);
  const oneTap = confirmsInOneTap(entry);
  // Replaces this sheet: a modal stacked on a native form sheet leaves the sheet deaf to touches
  // once it closes (react-native-screens, iOS 26).
  const open = () => router.replace({ pathname: '/confirm', params: { id: entry.id } });
  const confirm = () => (oneTap ? void actions.confirm(entry, {}, { named: true }) : open());

  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <SwipeAction
          label={t('review.skip')}
          icon="skip-forward"
          tone="neutral"
          methods={methods}
          onPress={() => void actions.skip(entry)}
        />
      )}
    >
      <View style={[styles.reviewRow, { backgroundColor: colors.surface }]}>
        <View style={styles.flex}>
          <ListRow
            title={row.title}
            subtitle={row.route}
            leading={row.leading}
            badges={
              <Badge
                label={line}
                tone={overdue ? 'expense' : 'success'}
                icon={overdue ? 'circle-alert' : 'clock'}
              />
            }
            trailing={
              <AmountText
                value={entry.amount}
                code="below"
                colored={!entry.toAccount}
                sign={entry.toAccount ? 'negativeOnly' : 'exceptZero'}
              />
            }
            accessibilityLabel={`${row.a11y(
              hidden ? t('amount.hidden') : spokenAmount(entry.amount, language),
            )}, ${line.toLowerCase()}`}
            accessibilityActions={[{ name: 'skip', label: t('review.skip') }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'skip') void actions.skip(entry);
            }}
            onPress={open}
            testID={`review-${entry.seq}`}
          />
        </View>
        {oneTap ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('review.confirmA11y', { title: row.title })}
            hitSlop={(MIN_TOUCH_TARGET - CHECK_SIZE) / 2}
            onPress={confirm}
            testID={`review-confirm-${entry.seq}`}
            style={({ pressed }) => [
              styles.check,
              { backgroundColor: colors.accent },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="check" size={18} color={colors.onColor} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={open}
            testID={`review-open-${entry.seq}`}
            style={({ pressed }) => [
              styles.reviewButton,
              { backgroundColor: colors.accentSoft },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[typography.badge, styles.reviewLabel, { color: colors.accent }]}>
              {t('review.review')}
            </Text>
          </Pressable>
        )}
      </View>
    </Swipeable>
  );
}

const CHECK_SIZE = 32;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.gutter * 2,
  },
  card: {
    overflow: 'hidden',
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.gutter,
  },
  flex: {
    flex: 1,
  },
  check: {
    width: CHECK_SIZE,
    height: CHECK_SIZE,
    borderRadius: CHECK_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewButton: {
    minHeight: CHECK_SIZE,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.button,
  },
  reviewLabel: {
    fontSize: 13,
  },
  confirmAll: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
    marginLeft: spacing.gutter,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.button,
  },
  confirmAllLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
});
