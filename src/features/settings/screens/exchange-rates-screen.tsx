import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useServices } from '@/di';
import { BASE_CURRENCY, type DatedRate } from '@/domain/finance';
import { displayRate } from '@/domain/money';
import { formatDay, formatWeekday } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  Badge,
  Icon,
  ListDivider,
  Notice,
  SectionLabel,
  Surface,
  SwipeAction,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { type RecentRate, useExchangeRates } from '../hooks/use-exchange-rates';

const COLLAPSED = 4;
// Display only: 18.40, 0.0543.
const rateText = (rate: string) => displayRate({ base: BASE_CURRENCY, quote: BASE_CURRENCY, rate });

/** Flow 9 C · Exchange rates: Banxico FIX (the only source in v1), recent days, manual rates. */
export function ExchangeRatesScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const view = useExchangeRates();
  const [expanded, setExpanded] = useState(false);
  if (view.loading) return <View style={{ flex: 1, backgroundColor: colors.screenBg }} />;

  const recent = expanded ? view.recent : view.recent.slice(0, COLLAPSED);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="exchange-rates"
    >
      <SourceCard view={view} />
      <Notice text={t('rates.caption')} />

      <SectionLabel>{t('rates.recent')}</SectionLabel>
      <Surface padded={false}>
        {recent.length === 0 ? (
          <Text style={[typography.body, styles.empty, { color: colors.textSecondary }]}>
            {t('rates.noRecent')}
          </Text>
        ) : (
          recent.map((row, index) => (
            <Fragment key={`${row.date}:${row.base}`}>
              {index > 0 && <ListDivider inset={spacing.gutter} />}
              <RecentRow row={row} showPair={view.showPair} />
            </Fragment>
          ))
        )}
        {view.recent.length > COLLAPSED && (
          <>
            <ListDivider inset={spacing.gutter} />
            <Pressable
              accessibilityRole="button"
              onPress={() => setExpanded(!expanded)}
              style={styles.row}
              testID="rates-show-all"
            >
              <Text style={[typography.body, styles.flex, { color: colors.accent }]}>
                {t(expanded ? 'rates.showLess' : 'rates.showAll')}
              </Text>
              <Icon
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.textTertiary}
              />
            </Pressable>
          </>
        )}
      </Surface>

      <SectionLabel>{t('rates.manualTitle')}</SectionLabel>
      <Surface padded={false}>
        {view.manual.map((rate) => (
          <Fragment key={`${rate.date}:${rate.base}`}>
            <ManualRow rate={rate} />
            <ListDivider inset={spacing.gutter} />
          </Fragment>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/rate/new')}
          style={styles.row}
          testID="rates-add"
        >
          <Icon name="circle-plus" size={18} color={colors.accent} />
          <Text style={[typography.body, { color: colors.accent }]}>{t('rates.add')}</Text>
        </Pressable>
      </Surface>
      <Notice text={t('rates.manualCaption')} />
    </ScrollView>
  );
}

function SourceCard({ view }: { view: ReturnType<typeof useExchangeRates> }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { source } = view;
  const status =
    source.kind === 'none'
      ? t('rates.none')
      : source.kind === 'today'
        ? t('rates.updatedToday')
        : source.kind === 'earlier'
          ? t('rates.usingEarlier', { day: formatWeekday(source.rate.date, language) })
          : t('rates.stale', { date: formatDay(source.rate.date, language) });
  const code = view.currencies[0]!;
  return (
    <Surface testID="rates-source">
      <View style={styles.sourceHead}>
        <View style={[styles.sourceIcon, { backgroundColor: colors.accentSoft }]}>
          <Icon
            name={source.kind === 'stale' || source.kind === 'none' ? 'cloud-off' : 'landmark'}
            size={18}
            color={colors.accent}
          />
        </View>
        <View style={styles.flex}>
          <Text style={[typography.headline, { color: colors.textPrimary }]}>
            {t('rates.source')}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{status}</Text>
        </View>
      </View>
      <ListDivider inset={0} />
      <View style={styles.sourceRate}>
        <View style={styles.flex}>
          <Text style={[typography.codeLarge, { color: colors.textPrimary }]}>
            {code}/{BASE_CURRENCY}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {source.kind === 'none' || source.kind === 'today'
              ? t('rates.inPesos', { code })
              : formatDay(source.rate.date, language)}
          </Text>
        </View>
        <Text style={[typography.amountHero, { color: colors.textPrimary }]} testID="rates-banxico">
          {source.kind === 'none' ? '—' : rateText(source.rate.rate)}
        </Text>
      </View>
    </Surface>
  );
}

function RecentRow({ row, showPair }: { row: RecentRate; showPair: boolean }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const shown = row.manual ?? row.banxico!;
  return (
    <View
      accessible
      accessibilityLabel={[
        formatDay(row.date, language),
        row.manual && row.banxico
          ? t('rates.replacedA11y', {
              banxico: rateText(row.banxico),
              manual: rateText(row.manual),
            })
          : rateText(shown),
      ].join(', ')}
      style={styles.row}
      testID={`rate-${row.date}`}
    >
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.textPrimary }]}>
          {formatDay(row.date, language)}
        </Text>
        {showPair && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {row.base}/{BASE_CURRENCY}
          </Text>
        )}
      </View>
      {row.manual && row.banxico && (
        <Text style={[typography.amountRow, styles.struck, { color: colors.textTertiary }]}>
          {rateText(row.banxico)}
        </Text>
      )}
      {row.manual && <Badge label={t('rates.manualTag')} tone="success" />}
      <Text style={[typography.amountRow, { color: colors.textPrimary }]}>{rateText(shown)}</Text>
    </View>
  );
}

function ManualRow({ rate }: { rate: DatedRate }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const key = { date: rate.date, base: rate.base, quote: rate.quote };

  async function remove() {
    await services.deleteManualRate(key);
    toast.show({
      message: t('rates.deleted'),
      icon: 'trash',
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.addManualRate({ ...key, rate: rate.rate }),
      },
    });
  }

  return (
    <Swipeable
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, _translation, methods) => (
        <SwipeAction
          label={t('rates.delete')}
          icon="trash"
          tone="destructive"
          methods={methods}
          onPress={() => void remove()}
        />
      )}
    >
      <View
        accessible
        accessibilityLabel={`${formatDay(rate.date, language)}, ${rate.base}/${rate.quote}, ${t('rates.manualTag')}, ${rateText(rate.rate)}`}
        accessibilityActions={[{ name: 'delete', label: t('rates.delete') }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') void remove();
        }}
        style={[styles.row, { backgroundColor: colors.surface }]}
        testID={`manual-rate-${rate.date}`}
      >
        <View style={styles.flex}>
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {formatDay(rate.date, language)}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {rate.base}/{rate.quote}
          </Text>
        </View>
        <Badge label={t('rates.manualTag')} tone="success" />
        <Text style={[typography.amountRow, { color: colors.textPrimary }]}>
          {rateText(rate.rate)}
        </Text>
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 4,
  },
  flex: {
    flex: 1,
  },
  empty: {
    padding: spacing.gutter,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  sourceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sourceIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceRate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
