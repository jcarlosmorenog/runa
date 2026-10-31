import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { ActionSheetIOS, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Category, CategoryType } from '@/domain/categories';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  Badge,
  Button,
  CategoryIcon,
  Icon,
  ListDivider,
  ListRow,
  ReorderableList,
  SectionLabel,
  SegmentedControl,
  Surface,
  radius,
  spacing,
  tileSize,
  typography,
  useTheme,
} from '@/ui';

import { useCategoryActions } from '../hooks/use-category-actions';
import { useCategoriesTab } from '../state/category-form-store';

const SUB_INSET = spacing.gutter * 2 + tileSize.small + spacing.xl;

/** Flow 7 A: Expenses · Income · Movements, subcategories under their parent, built-ins last. */
export function CategoriesScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const { ledger } = services;
  const { tab, setTab } = useCategoriesTab();
  const [showHidden, setShowHidden] = useState(false);
  const actions = useCategoryActions();
  const all = useObservable(ledger.allCategories(tab)) ?? [];
  const uncategorized = useObservable(
    ledger.uncategorized(tab === 'income' ? 'income' : 'expense'),
  );
  const uncategorizedCount = tab === 'movement' ? 0 : (uncategorized?.length ?? 0);

  const visible = (c: Category) => showHidden || !c.hidden;
  const parents = all.filter((c) => c.parentId === null && !c.builtIn);
  const builtIns = all.filter((c) => c.builtIn);
  const childrenOf = (id: string) => all.filter((c) => c.parentId === id);
  const hiddenCount = all.filter((c) => c.hidden).length;
  const shown = parents.filter((c) => !c.hidden);
  const subs = all.filter((c) => c.parentId !== null && !c.hidden);

  const tabs: { value: CategoryType; label: string }[] = [
    { value: 'expense', label: t('categories.expenses') },
    { value: 'income', label: t('categories.income') },
    { value: 'movement', label: t('categories.movements') },
  ];

  const siblingsOf = (c: Category) => parents.filter(visible).filter((p) => p.type === c.type);
  /** `to` is an index among `shown` (what's on screen); the use case wants it among all siblings. */
  const move = (key: string, to: number, shown: readonly Category[]) => {
    const target = shown[Math.max(0, Math.min(shown.length - 1, to))];
    const moved = all.find((c) => c.id === key);
    if (!target || !moved) return;
    const siblings = all.filter(
      (c) => c.parentId === moved.parentId && (c.builtIn === null) === (moved.builtIn === null),
    );
    void services.moveCategory(
      key,
      siblings.findIndex((c) => c.id === target.id),
    );
  };

  const open = (c: Category) => router.push({ pathname: '/category/[id]', params: { id: c.id } });
  // Long press: Edit · Hide · Delete (Flow 7 A). Built-ins: Edit only.
  const menu = (c: Category) => {
    if (c.builtIn) return open(c);
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: c.name,
        options: [
          t('edit.menuEdit'),
          t(c.hidden ? 'categories.unhide' : 'categories.hideCategory'),
          t('categories.deleteCategory'),
          t('edit.cancel'),
        ],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0) open(c);
        if (index === 1) void actions.setHidden(c, !c.hidden);
        if (index === 2) actions.remove(c, childrenOf(c.id));
      },
    );
  };

  /** `siblings` = reorderable with Move up / Move down (VoiceOver) and drag; built-ins aren't. */
  const row = (c: Category, sub = false, siblings?: readonly Category[]) => (
    <View style={c.hidden && styles.hiddenRow}>
      <ListRow
        title={c.name}
        subtitle={
          !sub && childrenOf(c.id).length > 0
            ? t('categories.subSummary', { count: childrenOf(c.id).length })
            : undefined
        }
        leading={
          <View style={styles.leading}>
            {sub && <Icon name="corner-down-right" size={18} color={colors.textTertiary} />}
            <CategoryIcon
              icon={c.icon}
              color={c.color}
              size={sub ? 'small' : 'medium'}
              subtle={sub}
            />
          </View>
        }
        badges={c.hidden ? <Badge label={t('categories.hidden')} /> : undefined}
        trailing={
          c.builtIn ? (
            <Icon name="lock" size={17} color={colors.textTertiary} />
          ) : c.hidden ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('categories.unhide')} ${c.name}`}
              hitSlop={10}
              onPress={() => void actions.setHidden(c, false)}
            >
              <Text style={[styles.link, { color: colors.accent }]}>{t('categories.unhide')}</Text>
            </Pressable>
          ) : (
            <Icon name="chevron-right" size={22} color={colors.textTertiary} />
          )
        }
        onPress={() => open(c)}
        // Draggable rows get their long press from the drag gesture (lift, or menu if unmoved).
        onLongPress={siblings ? undefined : () => menu(c)}
        accessibilityActions={
          siblings
            ? [
                { name: 'moveUp', label: t('categories.moveUp') },
                { name: 'moveDown', label: t('categories.moveDown') },
              ]
            : undefined
        }
        onAccessibilityAction={(event) => {
          if (!siblings) return;
          const at = siblings.findIndex((x) => x.id === c.id);
          if (event.nativeEvent.actionName === 'moveUp') move(c.id, at - 1, siblings);
          if (event.nativeEvent.actionName === 'moveDown') move(c.id, at + 1, siblings);
        }}
        testID={`category-row-${c.name}`}
      />
    </View>
  );

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="categories"
    >
      <SegmentedControl options={tabs} value={tab} onChange={setTab} testID="categories-tab" />

      <View style={styles.summary}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('categories.summary', { count: shown.length })} ·{' '}
          {t('categories.subSummary', { count: subs.length })}
        </Text>
        {hiddenCount > 0 && (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setShowHidden(!showHidden)}
          >
            <Text style={[styles.link, { color: colors.accent }]}>
              {showHidden
                ? t('categories.hideHidden')
                : t('categories.showHidden', { count: hiddenCount })}
            </Text>
          </Pressable>
        )}
      </View>

      {tab === 'movement' && (
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('categories.movementsCaption')}
        </Text>
      )}

      {uncategorizedCount > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('categories.uncategorized')}, ${t('categories.entries', { count: uncategorizedCount })}`}
          onPress={() =>
            router.push({ pathname: '/settings/uncategorized', params: { type: tab } })
          }
          testID="uncategorized-row"
          style={[styles.uncategorized, { backgroundColor: colors.warningSoft }]}
        >
          <View style={[styles.uncategorizedIcon, { backgroundColor: colors.warning }]}>
            <Icon name="tag-x" size={19} color={colors.onColor} />
          </View>
          <View style={styles.flex}>
            <Text style={[typography.body, { color: colors.warningText }]}>
              {t('categories.uncategorized')}
            </Text>
            <Text style={[typography.subhead, { color: colors.warningText }]}>
              {t('categories.entries', { count: uncategorizedCount })}
            </Text>
          </View>
          <Text style={[styles.link, { color: colors.warningText }]}>{t('categories.review')}</Text>
          <Icon name="chevron-right" size={22} color={colors.warningText} />
        </Pressable>
      )}

      {parents.filter(visible).length > 0 ? (
        <Surface padded={false}>
          <ReorderableList
            items={parents.filter(visible).map((parent) => ({ key: parent.id, parent }))}
            onReorder={(key, to) => move(key, to, parents.filter(visible))}
            onLongPress={(key) => menu(all.find((c) => c.id === key)!)}
            renderItem={({ parent }, handle, index) => (
              <>
                {index > 0 && <ListDivider inset={spacing.gutter + tileSize.medium + spacing.xl} />}
                {handle(row(parent, false, siblingsOf(parent)))}
                <ReorderableList
                  items={childrenOf(parent.id)
                    .filter(visible)
                    .map((child) => ({ key: child.id, child }))}
                  onReorder={(key, to) => move(key, to, childrenOf(parent.id).filter(visible))}
                  onLongPress={(key) => menu(all.find((c) => c.id === key)!)}
                  renderItem={({ child }, childHandle) => (
                    <>
                      <ListDivider inset={SUB_INSET} />
                      {childHandle(row(child, true, childrenOf(parent.id)))}
                    </>
                  )}
                />
              </>
            )}
          />
        </Surface>
      ) : (
        <Text style={[typography.subhead, styles.empty, { color: colors.textSecondary }]}>
          {t(
            tab === 'income'
              ? 'categories.emptyIncome'
              : tab === 'movement'
                ? 'categories.emptyMovement'
                : 'categories.emptyExpense',
          )}
        </Text>
      )}

      {builtIns.length > 0 && (
        <View>
          <SectionLabel>{t('categories.builtIn')}</SectionLabel>
          <Surface padded={false}>
            {builtIns.map((c, index) => (
              <Fragment key={c.id}>
                {index > 0 && <ListDivider inset={spacing.gutter + tileSize.medium + spacing.xl} />}
                {row(c)}
                {childrenOf(c.id)
                  .filter(visible)
                  .map((child) => (
                    <Fragment key={child.id}>
                      <ListDivider inset={SUB_INSET} />
                      {row(child, true)}
                    </Fragment>
                  ))}
              </Fragment>
            ))}
          </Surface>
        </View>
      )}

      <Button
        label={t(tab === 'movement' ? 'categories.newLabel' : 'categories.newCategory')}
        icon="plus"
        onPress={() => router.push({ pathname: '/category/new', params: { type: tab } })}
        testID="new-category"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 6,
  },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  link: {
    fontSize: 13,
    fontWeight: '700',
  },
  leading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hiddenRow: {
    opacity: 0.5,
  },
  uncategorized: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    padding: spacing.xl,
    borderRadius: radius.list,
  },
  uncategorizedIcon: {
    width: tileSize.medium,
    height: tileSize.medium,
    borderRadius: radius.tileMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: spacing.gutter,
  },
});
