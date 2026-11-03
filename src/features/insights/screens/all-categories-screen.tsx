import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { CategoryShare } from '@/domain/insights';
import { type LocalDate, localDate } from '@/domain/time';
import type { Category } from '@/domain/categories';
import { formatMonthYear, formatPercent, spokenAmount } from '@/shared/format';
import { useAmountsMasked } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  CategoryIcon,
  Icon,
  ListDivider,
  SegmentedControl,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

/** `month` is YYYY-MM-DD, from the route. */
type AllCategoriesProps = { month: string; type: 'expense' | 'income' };

/**
 * Flow 8 C · All categories (See all): the full ranked list with % of the total; a parent with
 * subcategories expands; a row opens its detail, Uncategorized the Flow 7 F fix-up list.
 */
export function AllCategoriesScreen({ month: param, type: initialType }: AllCategoriesProps) {
  const month = localDate(param);
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const today = services.calendar.today();
  const [type, setType] = useState(initialType);
  const view = useObservable(services.ledger.insights(month, today));
  const categories = [
    ...(useObservable(services.ledger.allCategories('expense')) ?? []),
    ...(useObservable(services.ledger.allCategories('income')) ?? []),
  ];
  if (!view) return null;
  const shares = type === 'expense' ? view.expenseShares : view.incomeShares;
  const byId = new Map(categories.map((c) => [c.id, c]));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="all-categories"
    >
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {formatMonthYear(month, language)}
      </Text>
      <SegmentedControl
        options={[
          { value: 'expense', label: t('insights.expenses') },
          { value: 'income', label: t('insights.income') },
        ]}
        value={type}
        onChange={setType}
        testID="all-categories-type"
      />
      {shares.length === 0 ? (
        <Text style={[typography.body, styles.center, { color: colors.textSecondary }]}>
          {t('ledger.noPeriodEntries')}
        </Text>
      ) : (
        <Surface padded={false}>
          {shares.map((share, i) => (
            <View key={share.categoryId ?? 'none'}>
              {i > 0 && <ListDivider inset={spacing.gutter + 40} />}
              <CategoryRow
                share={share}
                category={share.categoryId ? byId.get(share.categoryId) : undefined}
                hasChildren={categories.some((c) => c.parentId === share.categoryId)}
                month={month}
                type={type}
              />
            </View>
          ))}
        </Surface>
      )}
    </ScrollView>
  );
}

type CategoryRowProps = {
  share: CategoryShare;
  category: Category | undefined;
  hasChildren: boolean;
  month: LocalDate;
  type: 'expense' | 'income';
};

function CategoryRow({ share, category, hasChildren, month, type }: CategoryRowProps) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const masked = useAmountsMasked();
  const [open, setOpen] = useState(false);
  const name = category?.name ?? t('insights.uncategorized');
  return (
    <View>
      <View style={styles.row}>
        <Pressable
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
                  params: { id: share.categoryId, month },
                })
          }
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
          testID={`all-categories-${share.categoryId ?? 'none'}`}
        >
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
          <AmountText value={share.total} size="row" sign="negativeOnly" colored={false} />
          <Text style={[typography.code, styles.percent, { color: colors.textSecondary }]}>
            {masked ? '•••' : formatPercent(share.share)}
          </Text>
        </Pressable>
        {hasChildren ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('insights.subcategories')}
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
            hitSlop={8}
            style={styles.toggle}
            testID={`all-categories-expand-${share.categoryId}`}
          >
            <Icon
              name={open ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : (
          <View style={styles.toggle} />
        )}
      </View>
      {open && share.categoryId && category && <Subcategories parent={category} month={month} />}
    </View>
  );
}

function Subcategories({ parent, month }: { parent: Category; month: LocalDate }) {
  const { colors } = useTheme();
  const { t } = useT();
  const masked = useAmountsMasked();
  const services = useServices();
  const view = useObservable(
    services.ledger.categoryInsight(parent.id, month, services.calendar.today()),
  );
  const children = useObservable(services.ledger.allCategories(parent.type)) ?? [];
  if (!view) return null;
  return (
    <View testID={`all-categories-subs-${parent.id}`}>
      {view.subcategories.map((row) => {
        const sub = children.find((c) => c.id === row.categoryId);
        const name =
          row.categoryId === parent.id
            ? t('insights.categoryOther', { name: parent.name })
            : (sub?.name ?? '');
        return (
          <View key={row.categoryId ?? 'none'} style={[styles.row, styles.sub]}>
            <Text
              numberOfLines={1}
              style={[typography.field, styles.flex, { color: colors.textSecondary }]}
            >
              {name}
            </Text>
            <AmountText value={row.total} size="row" sign="negativeOnly" colored={false} />
            <Text style={[typography.code, styles.percent, { color: colors.textTertiary }]}>
              {masked ? '•••' : formatPercent(row.share)}
            </Text>
            <View style={styles.toggle} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.gutter * 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: spacing.md,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingLeft: spacing.gutter,
  },
  sub: {
    minHeight: 40,
    gap: spacing.md,
    paddingLeft: spacing.gutter + 40,
  },
  toggle: {
    width: 32,
    alignItems: 'center',
  },
  percent: {
    width: 48,
    textAlign: 'right',
  },
  center: {
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  pressed: {
    opacity: 0.6,
  },
  flex: {
    flex: 1,
  },
});
