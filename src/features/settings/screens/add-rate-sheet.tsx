import { router } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { BASE_CURRENCY, parseRate } from '@/domain/finance';
import { type CurrencyCode, displayRate } from '@/domain/money';
import type { LocalDate } from '@/domain/time';
import { dateOfDay, dayOfDate, formatDay } from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  DateTimeField,
  DetailRow,
  FieldError,
  FormField,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useExchangeRates } from '../hooks/use-exchange-rates';

/** Flow 9 C · + Add rate: date, pair and rate; replaces Banxico for that day in conversions. */
export function AddRateSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const rates = useExchangeRates();
  const [date, setDate] = useState<LocalDate>(rates.today);
  const [chosen, setBase] = useState<CurrencyCode | null>(null);
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);

  const base = chosen ?? rates.currencies[0]!;
  const rate = parseRate(text);
  const banxico = rates.recent.find((r) => r.date === date && r.base === base)?.banxico ?? null;
  const day = formatDay(date, language);
  const shown = (value: string) => displayRate({ base, quote: BASE_CURRENCY, rate: value });

  function choosePair() {
    const options = [...rates.currencies.map((c) => `${c}/${BASE_CURRENCY}`), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('rates.pair'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = rates.currencies[index];
        if (picked) setBase(picked);
      },
    );
  }

  async function add() {
    setTried(true);
    if (!rate) return;
    await services.addManualRate({ date, base, quote: BASE_CURRENCY, rate });
    router.back();
    toast.show({ message: t('rates.added'), icon: 'check' });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton label={t('edit.cancel')} onPress={() => router.back()} testID="rate-cancel" />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('rates.add')}
        </Text>
        <HeaderButton
          label={t('accountForm.add')}
          bold
          disabled={!text.trim()}
          onPress={() => void add()}
          testID="rate-save"
        />
      </View>
      <View style={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
          <DetailRow icon="calendar-range" label={t('rates.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(date)}
              label={t('rates.date')}
              // A rate is for today or an earlier day.
              onChange={(value) => {
                const picked = dayOfDate(value);
                setDate(picked > rates.today ? rates.today : picked);
              }}
              testID="rate-date"
            />
          </DetailRow>
          <DetailRow
            icon="arrow-left-right"
            label={t('rates.pair')}
            value={`${base}/${BASE_CURRENCY}`}
            onPress={rates.currencies.length > 1 ? choosePair : undefined}
            testID="rate-pair"
          />
        </View>
        {/* Natural height: the sheet's content is a plain column. */}
        <FormField label={t('rates.rate')} flex={0}>
          <View style={styles.suffixed}>
            <View style={styles.flex}>
              <TextField
                value={text}
                onChangeText={setText}
                placeholder={banxico ? shown(banxico) : '18.40'}
                keyboardType="decimal-pad"
                maxLength={10}
                testID="rate-value"
              />
            </View>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('rates.perOne', { quote: BASE_CURRENCY, base })}
            </Text>
          </View>
          {tried && !rate && <FieldError text={t('rates.rateRequired')} />}
        </FormField>
        <Notice
          text={
            banxico
              ? t('rates.replaces', { rate: shown(banxico), date: day })
              : t('rates.usedFor', { date: day })
          }
          testID="rate-note"
        />
      </View>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
  },
  card: {
    borderRadius: radius.field,
  },
  suffixed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
