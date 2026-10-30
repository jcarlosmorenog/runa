import { Fragment, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Category } from '@/domain/categories';
import { useT } from '@/shared/i18n';

import { Icon } from '../primitives/icon';
import { Surface } from '../primitives/surface';
import { spacing, tileSize, typography, useTheme } from '../tokens';
import { CategoryIcon } from './category-icon';
import { LinkButton } from './link-button';
import { ListDivider, ListRow } from './list-row';
import { SectionLabel } from './section-label';
import { TextField } from './text-field';

type CategoryPickerProps = {
  /** Visible categories of one type, in list order. */
  categories: readonly Category[];
  /** Most recently used first; shown on top under Recent. */
  recentIds: readonly string[];
  selectedId?: string;
  onSelect: (categoryId: string) => void;
  /** "+ New category" at the bottom (Flow 2 B → Flow 7 form). */
  create?: { label: string; onPress: () => void };
};

const SUB_INSET = spacing.gutter * 2 + tileSize.small + spacing.xl;

/** Folds case and accents so "cafe" finds "Café". */
const searchKey = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Flow 2 B: search, Recent, then the list grouped by parent with subcategories indented. */
export function CategoryPicker({
  categories,
  recentIds,
  selectedId,
  onSelect,
  create,
}: CategoryPickerProps) {
  const { colors } = useTheme();
  const { t } = useT();
  const [query, setQuery] = useState('');

  const byId = new Map(categories.map((c) => [c.id, c]));
  const recent = recentIds.flatMap((id) => byId.get(id) ?? []);
  const parents = categories.filter((c) => c.parentId === null || !byId.has(c.parentId));
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const matches = query
    ? categories.filter((c) => searchKey(c.name).includes(searchKey(query)))
    : [];

  const row = (category: Category, subtle = false) => (
    <ListRow
      title={category.name}
      leading={
        <CategoryIcon
          icon={category.icon}
          color={category.color}
          size={subtle ? 'small' : 'large'}
          subtle={subtle}
        />
      }
      trailing={
        category.id === selectedId ? (
          <Icon name="check" size={20} color={colors.accent} />
        ) : undefined
      }
      indent={subtle ? spacing.gutter : 0}
      selected={category.id === selectedId}
      onPress={() => onSelect(category.id)}
      testID={`category-${category.name}`}
    />
  );

  const list = (items: readonly Category[]) => (
    <Surface padded={false}>
      {items.map((category, index) => (
        <Fragment key={category.id}>
          {index > 0 && <ListDivider />}
          {row(category)}
          {childrenOf(category.id).map((child) => (
            <Fragment key={child.id}>
              <ListDivider inset={SUB_INSET} />
              {row(child, true)}
            </Fragment>
          ))}
        </Fragment>
      ))}
    </Surface>
  );

  return (
    <View style={styles.wrap}>
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('pickers.search')}
        icon="search"
        testID="category-search"
      />
      {query ? (
        matches.length > 0 ? (
          <Surface padded={false}>
            {matches.map((category, index) => (
              <Fragment key={category.id}>
                {index > 0 && <ListDivider />}
                {row(category)}
              </Fragment>
            ))}
          </Surface>
        ) : (
          <Text style={[typography.subhead, styles.none, { color: colors.textSecondary }]}>
            {t('pickers.noMatches')}
          </Text>
        )
      ) : (
        <>
          {recent.length > 0 && (
            <View>
              <SectionLabel>{t('pickers.recent')}</SectionLabel>
              <Surface padded={false}>
                {recent.map((category, index) => (
                  <Fragment key={category.id}>
                    {index > 0 && <ListDivider />}
                    {row(category)}
                  </Fragment>
                ))}
              </Surface>
            </View>
          )}
          <View>
            {recent.length > 0 && <SectionLabel>{t('pickers.category')}</SectionLabel>}
            {list(parents)}
          </View>
        </>
      )}
      {create && (
        <LinkButton
          icon="circle-plus"
          label={create.label}
          onPress={create.onPress}
          testID="create-category"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
  },
  none: {
    textAlign: 'center',
    paddingVertical: spacing.xxl,
  },
});
