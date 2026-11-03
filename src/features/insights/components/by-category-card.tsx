import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { InsightsView } from '@/domain/ports';
import { formatPercent, spokenAmount } from '@/shared/format';
import { useAmountsMasked } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  LinkButton,
  SegmentedControl,
  categoryColors,
  isCategoryColor,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { InsightsCard } from './card';
import { CurrencyChips, useOriginalCurrency } from './original';

const TOP = 6;

/**
 * Flow 8 A · By category: Expenses / Income, the top 6 parents with a bar for their share, then
 * Uncategorized in gray (→ the Flow 7 F fix-up list).
 */
export function ByCategoryCard({
  view,
  original = false,
}: {
  view: InsightsView;
  original?: boolean;
}) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { ledger } = useServices();
  const masked = useAmountsMasked();
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const categories = [
    ...(useObservable(ledger.allCategories('expense')) ?? []),
    ...(useObservable(ledger.allCategories('income')) ?? []),
  ];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const currency = useOriginalCurrency(view.original.currencies);
  const shares =
    original && currency
      ? ((type === 'expense' ? view.original.expenseShares : view.original.incomeShares)[
          currency
        ] ?? [])
      : type === 'expense'
        ? view.expenseShares
        : view.incomeShares;
  if (view.expenseShares.length === 0 && view.incomeShares.length === 0) return null;
  const named = shares.filter((s) => s.categoryId !== null).slice(0, TOP);
  const rows = [...named, ...shares.filter((s) => s.categoryId === null)];
  return (
    <InsightsCard
      title={t('insights.byCategory')}
      right={
        <View style={styles.switch}>
          <SegmentedControl
            options={[
              { value: 'expense', label: t('insights.expenses') },
              { value: 'income', label: t('insights.income') },
            ]}
            value={type}
            onChange={setType}
            testID="insights-category-type"
          />
        </View>
      }
      testID="insights-by-category"
    >
      {original && <CurrencyChips currencies={view.original.currencies} />}
      {rows.map((share) => {
        const category = share.categoryId ? byId.get(share.categoryId) : null;
        const name = category?.name ?? t('insights.uncategorized');
        const color =
          category && isCategoryColor(category.color)
            ? categoryColors[category.color]
            : colors.textTertiary;
        return (
          <Pressable
            key={share.categoryId ?? 'none'}
            accessibilityRole="button"
            accessibilityLabel={t('insights.categoryA11y', {
              name,
              amount: masked ? t('amount.hidden') : spokenAmount(share.total, language),
              percent: Math.round(share.share * 100),
              type: t(type === 'expense' ? 'insights.expensesWord' : 'insights.incomeWord'),
            })}
            onPress={() =>
              share.categoryId === null
                ? router.push('/settings/uncategorized')
                : router.push({
                    pathname: '/insights/category',
                    params: { id: share.categoryId, month: view.period.from },
                  })
            }
            style={styles.row}
            testID={`insights-category-${share.categoryId ?? 'none'}`}
          >
            <View style={styles.line}>
              <CategoryIcon
                icon={category?.icon ?? 'tag-x'}
                color={category?.color ?? 'gray'}
                size="small"
                subtle={!category}
              />
              <Text
                numberOfLines={1}
                style={[
                  typography.body,
                  styles.flex,
                  { color: category ? colors.textPrimary : colors.textSecondary },
                ]}
              >
                {name}
              </Text>
              <AmountText value={share.total} size="row" colored={false} sign="negativeOnly" />
              <Text style={[typography.code, styles.percent, { color: colors.textSecondary }]}>
                {masked ? '•••' : formatPercent(share.share)}
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: colors.fieldBg }]}>
              <View
                style={[styles.fill, { width: `${share.share * 100}%`, backgroundColor: color }]}
              />
            </View>
          </Pressable>
        );
      })}
      {shares.length > 0 && (
        <LinkButton
          label={t('insights.seeAll')}
          onPress={() =>
            router.push({
              pathname: '/insights/categories',
              params: { month: view.period.from, type },
            })
          }
          testID="insights-categories-all"
        />
      )}
    </InsightsCard>
  );
}

const styles = StyleSheet.create({
  switch: {
    width: 170,
  },
  row: {
    gap: 6,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  percent: {
    width: 48,
    textAlign: 'right',
  },
  track: {
    height: 4,
    marginLeft: 40,
    overflow: 'hidden',
    borderRadius: 2,
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
});
