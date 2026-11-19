import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect } from 'react';
import {
  ActionSheetIOS,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useServices } from '@/di';
import { type CategoryType, categoryName } from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import { useCreatedCategory } from '@/shared/created-category';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  Button,
  CURATED_ICONS,
  CategoryIcon,
  ColorSwatches,
  DetailRow,
  FieldError,
  HeaderButton,
  Icon,
  IconGrid,
  KeyboardDoneBar,
  LinkButton,
  ListDivider,
  Notice,
  SegmentedControl,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useCategoryActions } from '../hooks/use-category-actions';
import { fieldsOf, formSnapshot, useCategoryForm } from '../state/category-form-store';

/** from: picker = a Flow 2 / 3 picker · parent = Add subcategory in Edit category. */
type Params = {
  id?: string;
  type?: CategoryType;
  parentId?: string;
  from?: 'picker' | 'parent';
};

/** Flow 7 B: New category (`/category/new?type=`) and Edit category (`/category/[id]`). */
export function CategoryFormSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const params = useLocalSearchParams<Params>();
  const editingId = params.id && params.id !== 'new' ? params.id : null;
  const form = useCategoryForm();
  const actions = useCategoryActions();

  const all = useObservable(services.ledger.allCategories(form.type)) ?? [];
  const current = editingId ? all.find((c) => c.id === editingId) : undefined;
  const children = editingId ? all.filter((c) => c.parentId === editingId) : [];
  const parents = all.filter((c) => c.parentId === null && c.id !== editingId && !c.hidden);

  // Load once per opening: the saved category, or New with the tab's (or picker's) type.
  useEffect(() => {
    let active = true;
    if (editingId) {
      void services.categories.getCategory(editingId).then((c) => {
        if (active && c) useCategoryForm.getState().load(fieldsOf(c));
      });
    } else {
      useCategoryForm.getState().load({
        id: null,
        name: '',
        type: params.type ?? 'expense',
        parentId: params.parentId ?? null,
        icon: 'tag',
        color: 'orange',
      });
    }
    return () => {
      active = false;
    };
  }, [editingId, params.type, params.parentId, services.categories]);

  // The form store is shared, so Add subcategory (another form on top) replaces this one's
  // fields: load the saved category again when Edit comes back into view.
  useFocusEffect(
    useCallback(() => {
      if (!editingId || useCategoryForm.getState().id === editingId) return;
      void services.categories.getCategory(editingId).then((c) => {
        if (c) useCategoryForm.getState().load(fieldsOf(c));
      });
    }, [editingId, services.categories]),
  );

  // A subcategory added from Edit returns to the Categories list: close this sheet and the
  // Edit sheet under it (both on the root stack), leaving the tabs as they were.
  const close = () => (params.from === 'parent' ? router.dismiss(2) : router.back());

  const isNew = form.id === null;
  const loaded = isNew ? !editingId : form.id === editingId;
  const builtIn = current?.builtIn ?? null;
  const usage = editingId ? actions.usage[editingId] : undefined;
  const usedEntries = [editingId, ...children.map((c) => c.id)]
    .filter(Boolean)
    .reduce((n, id) => n + (actions.usage[id!]?.entries ?? 0), 0);
  const typeLocked = !!builtIn || (!isNew && usedEntries > 0);
  const dirty = loaded && formSnapshot(form) !== form.initial;

  let nameError: string | null = null;
  try {
    categoryName(form.name);
  } catch {
    nameError = form.name.trim() ? t('categories.nameTooLong') : t('categories.nameRequired');
  }
  if (form.duplicate) {
    nameError = t('categories.duplicateName', {
      name: `${form.duplicate.name} (${t(`categories.${form.duplicate.type === 'income' ? 'income' : form.duplicate.type === 'movement' ? 'movements' : 'expenses'}`)})`,
    });
  }

  async function save() {
    form.trySave();
    if (nameError && !form.duplicate) return;
    const input = {
      name: form.name,
      type: form.type,
      parentId: form.type === 'movement' ? null : form.parentId,
      icon: form.icon,
      color: form.color,
    };
    try {
      const saved = isNew
        ? await services.createCategory(input)
        : await services.updateCategory(form.id!, input);
      if (isNew && params.from === 'picker') useCreatedCategory.getState().publish(saved);
      close();
      toast.show({ message: t(isNew ? 'categories.created' : 'categories.saved') });
    } catch (error) {
      if (error instanceof DomainError && error.code === 'duplicate_name') {
        const clash = await services.categories.findCategoryByName(form.name);
        form.setDuplicate({
          name: clash?.name ?? form.name.trim(),
          type: clash?.type ?? form.type,
        });
        return;
      }
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
    }
  }

  function chooseParent() {
    const options = [t('categories.topLevel'), ...parents.map((p) => p.name), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('categories.subcategoryOf'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index === 0) form.set({ parentId: null });
        else if (index <= parents.length) form.set({ parentId: parents[index - 1]!.id });
      },
    );
  }

  const types: { value: CategoryType; label: string }[] = [
    { value: 'expense', label: t('categories.expense') },
    { value: 'income', label: t('categories.incomeType') },
    { value: 'movement', label: t('categories.movement') },
  ];
  const parent = parents.find((p) => p.id === form.parentId);
  const canHaveSubs =
    !isNew &&
    form.type !== 'movement' &&
    current?.parentId === null &&
    builtIn !== 'balance_adjustment';

  return (
    <>
      {/* Unsaved edits can't be swiped away. */}
      <Stack.Screen options={{ gestureEnabled: !dirty }} />
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={close} testID="category-cancel" />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t(
            isNew
              ? form.type === 'movement'
                ? 'categories.newLabel'
                : 'categories.newCategory'
              : 'categories.editCategory',
          )}
        </Text>
        <HeaderButton
          label={t('edit.save')}
          bold
          disabled={isNew ? !form.name.trim() : !dirty}
          onPress={() => void save()}
          testID="category-save"
        />
      </View>
      {loaded && (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: colors.screenBg }}
          contentContainerStyle={styles.content}
          testID="category-form"
        >
          <View style={styles.section}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('categories.name')}
            </Text>
            <View style={[styles.nameBox, { backgroundColor: colors.surface }]}>
              <CategoryIcon icon={form.icon} color={form.color} size="medium" />
              <TextInput
                value={form.name}
                onChangeText={(name) => form.set({ name })}
                editable={!builtIn}
                placeholder={t('categories.name')}
                placeholderTextColor={colors.textTertiary}
                accessibilityLabel={t('categories.name')}
                autoFocus={isNew}
                maxLength={40}
                returnKeyType="done"
                testID="category-name"
                style={[typography.headline, styles.nameInput, { color: colors.textPrimary }]}
              />
            </View>
            {form.triedSave && nameError && <FieldError text={nameError} testID="name-error" />}
            {usage && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('categories.usage', {
                  entries: t('categories.entries', { count: usage.entries }),
                  amount: `${usage.monthTotal.currency} ${formatAmount(usage.monthTotal, 'negativeOnly')}`,
                })}
              </Text>
            )}
          </View>

          <View style={styles.section}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('categories.type')}
            </Text>
            <View style={typeLocked && styles.locked} pointerEvents={typeLocked ? 'none' : 'auto'}>
              <SegmentedControl
                options={types}
                value={form.type}
                onChange={(type) => form.set({ type, parentId: null })}
                testID="category-type"
              />
            </View>
            {typeLocked && (
              <Notice
                text={
                  builtIn
                    ? t('categories.builtInLocked')
                    : t('categories.typeLocked', { count: usedEntries })
                }
              />
            )}
          </View>

          <View style={styles.section}>
            <Text style={[typography.label, { color: colors.textSecondary }]}>
              {t('categories.iconColor')}
            </Text>
            <ColorSwatches value={form.color} onChange={(color) => form.set({ color })} />
            <IconGrid
              icons={
                CURATED_ICONS.includes(form.icon as never)
                  ? CURATED_ICONS
                  : [form.icon as never, ...CURATED_ICONS.slice(0, -1)]
              }
              value={form.icon}
              color={form.color}
              onChange={(icon) => form.set({ icon })}
              more={{
                label: t('categories.moreIcons'),
                onPress: () => router.push('/category/icons'),
              }}
            />
          </View>

          {/* Also when editing: moving a subcategory to another parent (Flow 7 C). */}
          {form.type !== 'movement' && !builtIn && children.length === 0 && (
            <Surface padded={false}>
              <DetailRow
                icon="corner-down-right"
                label={t('categories.subcategoryOf')}
                value={parent?.name ?? t('categories.topLevel')}
                onPress={chooseParent}
                testID="category-parent"
              />
            </Surface>
          )}

          {canHaveSubs && current && (
            <View style={styles.section}>
              <Text style={[typography.label, { color: colors.textSecondary }]}>
                {t('categories.subcategories')}
              </Text>
              <Surface padded={false}>
                {children.map((child, index) => (
                  <Fragment key={child.id}>
                    {index > 0 && <ListDivider inset={spacing.gutter * 2 + 30} />}
                    <View style={styles.subRow}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${t('categories.remove')} ${child.name}`}
                        hitSlop={8}
                        onPress={() => actions.removeSubcategory(child, current)}
                      >
                        <Icon name="circle-minus" size={22} color={colors.expense} />
                      </Pressable>
                      <CategoryIcon icon={child.icon} color={child.color} size="tiny" />
                      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
                        {child.name}
                      </Text>
                    </View>
                  </Fragment>
                ))}
                <View style={styles.addSub}>
                  <LinkButton
                    icon="circle-plus"
                    label={t('categories.addSubcategory')}
                    onPress={() =>
                      router.push({
                        pathname: '/category/new',
                        params: { type: form.type, parentId: current.id, from: 'parent' },
                      })
                    }
                    testID="add-subcategory"
                  />
                </View>
              </Surface>
            </View>
          )}

          {!isNew && current && !builtIn && (
            <View style={styles.section}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  void actions.setHidden(current, !current.hidden).then(() => router.back())
                }
                testID="category-hide"
                style={[styles.secondary, { backgroundColor: colors.surface }]}
              >
                <Icon
                  name={current.hidden ? 'eye' : 'eye-off'}
                  size={18}
                  color={colors.textPrimary}
                />
                <Text style={[styles.secondaryLabel, { color: colors.textPrimary }]}>
                  {t(current.hidden ? 'categories.unhideCategory' : 'categories.hideCategory')}
                </Text>
              </Pressable>
              <Button
                label={t('categories.deleteCategory')}
                icon="trash"
                variant="danger"
                onPress={() => actions.remove(current, children, () => router.back())}
                testID="category-delete"
              />
            </View>
          )}

          {builtIn && (
            <Notice
              text={t(
                builtIn === 'balance_adjustment'
                  ? 'categories.builtInAdjustment'
                  : 'categories.builtInFees',
              )}
            />
          )}

          {isNew && (
            <Button
              label={t('categories.createCategory')}
              icon="plus"
              disabled={!form.name.trim()}
              onPress={() => void save()}
              testID="category-create"
            />
          )}
        </ScrollView>
      )}
      <KeyboardDoneBar label={t('pickers.done')} />
    </>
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
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  content: {
    gap: spacing.gutter,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 3,
  },
  section: {
    gap: spacing.md,
  },
  nameBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    padding: spacing.xl,
    borderRadius: radius.list - 2,
  },
  nameInput: {
    flex: 1,
    paddingVertical: spacing.sm,
  },
  locked: {
    opacity: 0.5,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  addSub: {
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.lg,
  },
  flex: {
    flex: 1,
  },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: 48,
    borderRadius: radius.button,
  },
  secondaryLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
});
