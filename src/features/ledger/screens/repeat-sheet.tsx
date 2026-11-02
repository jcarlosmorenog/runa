import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import type { Repeat } from '@/application/schedules';
import { useServices } from '@/di';
import {
  MAX_TIMES,
  type Recurrence,
  type SeriesEnd,
  clampsInShortMonths,
  occurrences,
} from '@/domain/schedules';
import { type LocalDate, addDays, localDate } from '@/domain/time';
import { formatDay, formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { repeatHint, repeatLabel } from '@/shared/repeat-copy';
import {
  DateTimeField,
  HeaderButton,
  Icon,
  ListDivider,
  SectionLabel,
  SegmentedControl,
  Stepper,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useDraftStore } from '../state/use-draft-store';

type Choice = 'never' | Recurrence['frequency'];
const CHOICES: readonly Choice[] = [
  'never',
  'weekly',
  'biweekly',
  'semimonthly',
  'monthly',
  'yearly',
  'custom',
];
type Unit = 'days' | 'weeks' | 'months';

/**
 * Flow 4 D · Repeat editor: how often, when it ends, whether the amount changes. Starts on is the
 * navigator's day (`?start=`). Done returns the choice to the form.
 */
export function RepeatSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const { start: startParam } = useLocalSearchParams<{ start: string }>();
  const start = localDate(startParam);
  const today = services.calendar.today();
  const { useDraft } = useDraftStore();
  const current = useDraft((s) => s.repeat);
  const setRepeat = useDraft((s) => s.setRepeat);

  const [choice, setChoice] = useState<Choice>(current?.recurrence.frequency ?? 'never');
  const [every, setEvery] = useState(
    current?.recurrence.frequency === 'custom' ? current.recurrence.every : 2,
  );
  const [unit, setUnit] = useState<Unit>(
    current?.recurrence.frequency === 'custom' ? current.recurrence.unit : 'months',
  );
  const [endKind, setEndKind] = useState<SeriesEnd['kind']>(current?.end.kind ?? 'never');
  const [times, setTimes] = useState(current?.end.kind === 'after' ? current.end.times : 12);
  const [endDate, setEndDate] = useState<LocalDate>(
    current?.end.kind === 'on' ? current.end.date : addDays(start, 365),
  );
  const [amountVaries, setAmountVaries] = useState(current?.amountVaries ?? false);

  const recurrence: Recurrence | null =
    choice === 'never'
      ? null
      : choice === 'custom'
        ? { frequency: 'custom', every, unit }
        : { frequency: choice };
  const end: SeriesEnd =
    endKind === 'after'
      ? { kind: 'after', times }
      : endKind === 'on'
        ? { kind: 'on', date: endDate }
        : { kind: 'never' };

  function done() {
    const repeat: Repeat | null = recurrence ? { recurrence, end, amountVaries } : null;
    setRepeat(repeat);
    router.back();
  }

  const startsNow = start <= today;
  const preview = recurrence ? occurrences(start, recurrence, end, { limit: 4 }) : [];
  const shown = (startsNow ? preview.slice(1) : preview).map((o) =>
    formatDayMonth(o.date, language),
  );
  const all =
    recurrence && end.kind !== 'never'
      ? occurrences(start, recurrence, end, { limit: MAX_TIMES })
      : [];

  return (
    <>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="repeat-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('repeat.title')}
        </Text>
        <HeaderButton label={t('pickers.done')} bold onPress={done} testID="repeat-done" />
      </View>
      <ScrollView
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        testID="repeat-sheet"
      >
        <Surface padded={false}>
          {CHOICES.map((item, index) => (
            <Fragment key={item}>
              {index > 0 && <ListDivider inset={spacing.gutter} />}
              <Option
                label={t(`repeat.${item}`)}
                hint={item === 'never' ? undefined : repeatHint(t, language, item, start)}
                selected={choice === item}
                onPress={() => setChoice(item)}
                testID={`repeat-${item}`}
              />
            </Fragment>
          ))}
          {choice === 'custom' && (
            <View style={styles.custom}>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                {t('repeat.every')}
              </Text>
              <Stepper
                value={every}
                min={1}
                max={99}
                onChange={setEvery}
                label={t('repeat.every')}
                testID="repeat-every"
              />
              <View style={styles.flex}>
                <SegmentedControl
                  options={(['days', 'weeks', 'months'] as const).map((u) => ({
                    value: u,
                    label: t(`repeat.units.${u}`),
                  }))}
                  value={unit}
                  onChange={setUnit}
                  testID="repeat-unit"
                />
              </View>
            </View>
          )}
        </Surface>

        {recurrence && (
          <>
            <View style={styles.section}>
              <SectionLabel>{t('repeat.ends')}</SectionLabel>
              <Surface padded={false}>
                <Option
                  label={t('repeat.never')}
                  selected={endKind === 'never'}
                  onPress={() => setEndKind('never')}
                  testID="ends-never"
                />
                <ListDivider inset={spacing.gutter} />
                <Option
                  label={t('repeat.endAfter')}
                  selected={endKind === 'after'}
                  onPress={() => setEndKind('after')}
                  testID="ends-after"
                  trailing={
                    endKind === 'after' ? (
                      <View style={styles.inline}>
                        <Stepper
                          value={times}
                          min={2}
                          max={MAX_TIMES}
                          onChange={setTimes}
                          label={t('repeat.times')}
                          testID="ends-times"
                        />
                        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                          {t('repeat.times')}
                        </Text>
                      </View>
                    ) : undefined
                  }
                />
                <ListDivider inset={spacing.gutter} />
                <Option
                  label={t('repeat.endOn')}
                  selected={endKind === 'on'}
                  onPress={() => setEndKind('on')}
                  testID="ends-on"
                  trailing={
                    endKind === 'on' ? (
                      <DateTimeField
                        mode="date"
                        value={new Date(`${endDate}T12:00:00`)}
                        onChange={(d) => {
                          const pad = (n: number) => String(n).padStart(2, '0');
                          setEndDate(
                            localDate(
                              `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
                            ),
                          );
                        }}
                        label={t('repeat.endOn')}
                        testID="ends-date"
                      />
                    ) : undefined
                  }
                />
              </Surface>
            </View>

            <Surface padded={false}>
              <View style={styles.toggle}>
                <View style={styles.flex}>
                  <Text style={[typography.body, { color: colors.textPrimary }]}>
                    {t('repeat.amountVaries')}
                  </Text>
                  <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                    {t('repeat.amountVariesHint')}
                  </Text>
                </View>
                <Switch
                  value={amountVaries}
                  onValueChange={setAmountVaries}
                  trackColor={{ true: colors.accent }}
                  accessibilityLabel={t('repeat.amountVaries')}
                  testID="repeat-varies"
                />
              </View>
            </Surface>
          </>
        )}

        <Surface padded={false}>
          <View style={styles.toggle}>
            <Text style={[typography.body, styles.flex, { color: colors.textSecondary }]}>
              {t('repeat.startsOn')}
            </Text>
            <Text style={[typography.body, { color: colors.textPrimary }]}>
              {formatDay(start, language)}
            </Text>
            <Icon name="lock" size={14} color={colors.textTertiary} />
          </View>
        </Surface>
        {!recurrence && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('repeat.startsOnHint')}
          </Text>
        )}

        {recurrence && (
          <View
            style={[styles.preview, { backgroundColor: colors.accentSoft }]}
            testID="repeat-preview"
          >
            <Icon name="calendar-range" size={16} color={colors.accent} />
            <View style={styles.flex}>
              <Text style={[typography.body, { color: colors.accent }]}>
                {t(startsNow ? 'repeat.next' : 'repeat.first', { dates: shown.join(' · ') })}
              </Text>
              <Text style={[typography.subhead, { color: colors.textPrimary }]}>
                {[
                  repeatLabel(t, language, recurrence, start),
                  end.kind === 'never'
                    ? t('repeat.noEnd')
                    : all.length > 0
                      ? t('repeat.summaryTimes', {
                          count: all.length,
                          date: formatDay(all.at(-1)!.date, language),
                        })
                      : '',
                  amountVaries ? t('repeat.onConfirm') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </View>
        )}
        {recurrence && clampsInShortMonths(start, recurrence) && (
          <Caption icon="info" text={t('repeat.clampNote')} />
        )}
        {recurrence && (
          <Caption
            icon="calendar-range"
            text={t(startsNow ? 'repeat.startsTodayNote' : 'repeat.futureNote')}
          />
        )}
      </ScrollView>
    </>
  );
}

type OptionProps = {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  trailing?: ReactNode;
  testID: string;
};

function Option({ label, hint, selected, onPress, trailing, testID }: OptionProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={styles.option}
    >
      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>{label}</Text>
      {trailing ??
        (hint ? (
          <Text
            style={[
              typography.subhead,
              { color: selected ? colors.textPrimary : colors.textSecondary },
            ]}
          >
            {hint}
          </Text>
        ) : null)}
      {selected && <Icon name="check" size={16} color={colors.accent} />}
    </Pressable>
  );
}

function Caption({ icon, text }: { icon: 'info' | 'calendar-range'; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.caption}>
      <Icon name={icon} size={14} color={colors.textTertiary} />
      <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.gutter,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter,
    paddingBottom: 48,
  },
  section: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 46,
    paddingHorizontal: spacing.gutter,
  },
  custom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
  },
  preview: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.gutter,
    borderRadius: radius.list,
  },
  caption: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
