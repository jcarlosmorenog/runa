import { Fragment } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type CategoryType, SEED_CATEGORIES, type SeedCategory } from '@/domain/categories';
import { useT } from '@/shared/i18n';
import {
  Button,
  CategoryIcon,
  Icon,
  ListDivider,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useSetup } from '../hooks/use-setup';
import { StepLayout } from './step-layout';

const CHOOSABLE = SEED_CATEGORIES.filter((seed) => !seed.builtIn);
const BUILT_IN = SEED_CATEGORIES.filter((seed) => seed.builtIn);
const GROUPS: readonly { type: CategoryType; label: 'expenses' | 'income' | 'movements' }[] = [
  { type: 'expense', label: 'expenses' },
  { type: 'income', label: 'income' },
  { type: 'movement', label: 'movements' },
];

/** Flow 1 step "Categories": the R11 seeds, all checked; Fees, Interest, Balance Adjustment locked. */
export function CategoriesStep() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { progress, update } = useSetup();
  if (!progress) return null;

  const skip = new Set(progress.skip);
  // A subcategory goes with its parent.
  const isOn = (seed: SeedCategory) =>
    !skip.has(seed.key) && !(seed.parentKey && skip.has(seed.parentKey));
  const selected = CHOOSABLE.filter(isOn).length;

  function toggle(seed: SeedCategory) {
    const next = new Set(skip);
    if (next.has(seed.key)) next.delete(seed.key);
    else next.add(seed.key);
    update({ skip: [...next] });
  }

  function setGroup(seeds: readonly SeedCategory[], on: boolean) {
    const next = new Set(skip);
    for (const seed of seeds) {
      if (on) next.delete(seed.key);
      else next.add(seed.key);
    }
    update({ skip: [...next] });
  }

  return (
    <StepLayout
      title={t('setup.categories.title')}
      subtitle={t('setup.categories.subtitle')}
      testID="setup-categories"
      footer={
        <>
          <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
            <Text style={{ color: colors.textPrimary }}>
              {t('setup.categories.selected', { count: selected, total: CHOOSABLE.length })}
            </Text>
            {' · '}
            {t('setup.categories.alwaysCount', { count: BUILT_IN.length })}
          </Text>
          <Button
            label={t('setup.categories.use')}
            onPress={() => update({ step: 'accounts' })}
            testID="setup-use-categories"
          />
          <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
            {t('setup.categories.footnote')}
          </Text>
        </>
      }
    >
      {GROUPS.map(({ type, label }) => {
        const seeds = CHOOSABLE.filter((seed) => seed.type === type);
        const allOn = seeds.every(isOn);
        return (
          <View key={type} style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[typography.label, { color: colors.textSecondary }]}>
                {t(`categories.${label}`)}{' '}
                <Text style={{ color: colors.textTertiary }}>{seeds.length}</Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setGroup(seeds, !allOn)}
                testID={`toggle-${type}`}
              >
                <Text style={[typography.subhead, styles.link, { color: colors.accent }]}>
                  {t(allOn ? 'setup.categories.deselectAll' : 'setup.categories.selectAll')}
                </Text>
              </Pressable>
            </View>
            <Surface padded={false}>
              {seeds.map((seed, index) => {
                const parentOff = !!seed.parentKey && skip.has(seed.parentKey);
                return (
                  <Fragment key={seed.key}>
                    {index > 0 && <ListDivider inset={spacing.gutter + 40} />}
                    <SeedRow
                      seed={seed}
                      name={seed.names[language]}
                      checked={isOn(seed)}
                      disabled={parentOff}
                      onPress={() => toggle(seed)}
                    />
                  </Fragment>
                );
              })}
            </Surface>
          </View>
        );
      })}

      <View style={styles.section}>
        <Text style={[typography.label, { color: colors.textSecondary }]}>
          {t('setup.categories.alwaysCreated')}{' '}
          <Text style={{ color: colors.textTertiary }}>{BUILT_IN.length}</Text>
        </Text>
        <Surface padded={false}>
          {BUILT_IN.map((seed, index) => (
            <Fragment key={seed.key}>
              {index > 0 && <ListDivider inset={spacing.gutter + 40} />}
              <View
                accessible
                accessibilityLabel={`${seed.names[language]}, ${t(`setup.categories.builtIn.${seed.builtIn!}`)}`}
                style={styles.row}
              >
                <Icon name="lock" size={16} color={colors.textTertiary} />
                <CategoryIcon icon={seed.icon} color={seed.color} size="medium" />
                <View style={styles.flex}>
                  <Text style={[typography.body, { color: colors.textPrimary }]}>
                    {seed.names[language]}
                  </Text>
                  <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                    {t(`setup.categories.builtIn.${seed.builtIn!}`)}
                  </Text>
                </View>
              </View>
            </Fragment>
          ))}
        </Surface>
      </View>
    </StepLayout>
  );
}

type SeedRowProps = {
  seed: SeedCategory;
  name: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
};

function SeedRow({ seed, name, checked, disabled, onPress }: SeedRowProps) {
  const { colors } = useTheme();
  const sub = !!seed.parentKey;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={name}
      disabled={disabled}
      onPress={onPress}
      testID={`seed-${seed.key}`}
      style={[styles.row, sub && styles.subRow, !checked && styles.off]}
    >
      <View
        style={[
          styles.box,
          checked
            ? { backgroundColor: colors.accent, borderColor: colors.accent }
            : { borderColor: colors.textTertiary },
        ]}
      >
        {checked && <Icon name="check" size={14} color={colors.onColor} />}
      </View>
      {sub && <Icon name="corner-down-right" size={14} color={colors.textTertiary} />}
      <CategoryIcon
        icon={seed.icon}
        color={seed.color}
        size={sub ? 'small' : 'medium'}
        subtle={sub}
      />
      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>{name}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  link: {
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  subRow: {
    paddingLeft: spacing.gutter + spacing.md,
  },
  off: {
    opacity: 0.45,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.badge,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
