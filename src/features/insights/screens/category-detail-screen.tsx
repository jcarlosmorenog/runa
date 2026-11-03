import { Stack } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Period } from '@/domain/insights';
import { firstOfMonth, localDate } from '@/domain/time';
import { formatMonth, formatMonthYear, formatPercent, spokenAmount } from '@/shared/format';
import { useAmountsMasked, useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  ListDivider,
  MonthBars,
  SectionLabel,
  Surface,
  categoryColors,
  isCategoryColor,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useChangeCopy } from '../hooks/use-change-copy';

type CategoryDetailProps = {
  categoryId: string;
  /** YYYY-MM-DD, from the route. */
  month: string;
  /** The month's entries for the category and its subcategories (the Ledger's rows). */
  renderEntries: (period: Period, categoryIds: readonly string[]) => ReactNode;
};

/**
 * Flow 8 C · Category detail: the month's total vs last month, 6-month bars (tap one to switch
 * month), subcategories (the parent's own entries as "Groceries (other)") and the entries.
 */
export function CategoryDetailScreen({ categoryId, month, renderEntries }: CategoryDetailProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const masked = useAmountsMasked();
  const { formatWholeAmount } = useMaskedAmounts();
  const changeCopy = useChangeCopy();
  const today = services.calendar.today();
  const [selected, setSelected] = useState(() => firstOfMonth(localDate(month)));
  const view = useObservable(services.ledger.categoryInsight(categoryId, selected, today));
  const categories = [
    ...(useObservable(services.ledger.allCategories('expense')) ?? []),
    ...(useObservable(services.ledger.allCategories('income')) ?? []),
  ];
  const category = categories.find((c) => c.id === categoryId);
  if (!view || !category) return null;
  const children = categories.filter((c) => c.parentId === categoryId);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const color = isCategoryColor(category.color) ? categoryColors[category.color] : colors.accent;
  const index = view.months.findIndex((m) => m.month === selected);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="category-insight"
    >
      <Stack.Screen options={{ title: category.name }} />
      <Surface>
        <View style={styles.head}>
          <CategoryIcon icon={category.icon} color={category.color} />
          <View style={styles.flex}>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>
              {formatMonthYear(selected, language)}
            </Text>
            <AmountText
              value={view.total}
              size="hero"
              sign="negativeOnly"
              colored={false}
              testID="category-insight-total"
            />
            <Text style={[typography.code, { color: colors.textSecondary }]}>
              {changeCopy(view.total, view.previousTotal, 'insights.vsLastMonth')}
            </Text>
          </View>
        </View>
        <MonthBars
          bars={view.months.map((m) => ({
            label: formatMonth(m.month, language),
            value: m.total.amountMinor,
            accessibilityLabel: t('insights.monthBarA11y', {
              month: formatMonthYear(m.month, language),
              amount: masked ? t('amount.hidden') : spokenAmount(m.total, language),
            }),
          }))}
          selected={index}
          onSelect={(i) => setSelected(view.months[i]!.month)}
          color={color}
          selectedLabel={formatWholeAmount(view.total)}
          testID="category-insight-bars"
        />
      </Surface>

      {children.length > 0 && view.subcategories.length > 0 && (
        <View>
          <SectionLabel>{t('insights.subcategories')}</SectionLabel>
          <Surface padded={false}>
            {view.subcategories.map((row, i) => {
              const sub = row.categoryId ? byId.get(row.categoryId) : undefined;
              const own = row.categoryId === categoryId;
              const name = own
                ? t('insights.categoryOther', { name: category.name })
                : (sub?.name ?? t('insights.uncategorized'));
              return (
                <View key={row.categoryId ?? 'none'}>
                  {i > 0 && <ListDivider inset={spacing.gutter + 40} />}
                  <View
                    accessible
                    accessibilityLabel={t('insights.categoryA11y', {
                      name,
                      amount: masked ? t('amount.hidden') : spokenAmount(row.total, language),
                      percent: Math.round(row.share * 100),
                      type: category.name,
                    })}
                    style={styles.row}
                    testID={`category-insight-sub-${row.categoryId}`}
                  >
                    <CategoryIcon
                      icon={sub?.icon ?? category.icon}
                      color={sub?.color ?? category.color}
                      size="small"
                      subtle={own}
                    />
                    <Text
                      numberOfLines={1}
                      style={[typography.body, styles.flex, { color: colors.textPrimary }]}
                    >
                      {name}
                    </Text>
                    <AmountText value={row.total} size="row" sign="negativeOnly" colored={false} />
                    <Text
                      style={[typography.code, styles.percent, { color: colors.textSecondary }]}
                    >
                      {masked ? '•••' : formatPercent(row.share)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Surface>
        </View>
      )}

      <View>
        <SectionLabel>{t('insights.entriesTitle')}</SectionLabel>
        {renderEntries(view.period, [categoryId, ...children.map((c) => c.id)])}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 4,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
  },
  percent: {
    width: 48,
    textAlign: 'right',
  },
  flex: {
    flex: 1,
  },
});
