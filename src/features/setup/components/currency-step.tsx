import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type CatalogCurrency, CURRENCY_CATALOG, type CurrencyCode } from '@/domain/money';
import { useT } from '@/shared/i18n';
import {
  Button,
  Icon,
  LinkButton,
  ListDivider,
  Notice,
  SectionLabel,
  Surface,
  TextField,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useSetup } from '../hooks/use-setup';
import { StepLayout } from './step-layout';

// MXN preselected, USD second (the catalog's first two).
const SUGGESTED = CURRENCY_CATALOG.slice(0, 2).map((c) => c.code);

/** Flow 1 step "Base currency": MXN preselected, USD second, search for the rest. */
export function CurrencyStep() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const services = useServices();
  const { progress, update } = useSetup();
  const [query, setQuery] = useState('');
  if (!progress) return null;

  const selected = progress.baseCurrency;
  const named = CURRENCY_CATALOG.map((c) => ({
    ...c,
    name: t(`currencies.${c.code}` as 'currencies.MXN'),
  }));
  const needle = query.trim().toLocaleLowerCase(language);
  const matches = needle
    ? named.filter(
        (c) =>
          c.code.toLocaleLowerCase(language).includes(needle) ||
          c.name.toLocaleLowerCase(language).includes(needle),
      )
    : [];
  const rest = named.filter((c) => !SUGGESTED.includes(c.code));

  const list = (items: readonly (CatalogCurrency & { name: string })[]) => (
    <Surface padded={false}>
      {items.map((item, index) => (
        <Fragment key={item.code}>
          {index > 0 && <ListDivider inset={spacing.gutter * 2 + 36} />}
          <CurrencyRow
            code={item.code}
            name={item.name}
            symbol={item.symbol}
            selected={item.code === selected}
            onPress={() => update({ baseCurrency: item.code })}
          />
        </Fragment>
      ))}
    </Surface>
  );

  return (
    <StepLayout
      title={t('setup.currency.title')}
      subtitle={t('setup.currency.subtitle')}
      testID="setup-currency"
      footer={
        <>
          {selected !== BASE_CURRENCY && <Notice text={t('setup.currency.mxnOnly')} />}
          <Button
            label={
              selected === BASE_CURRENCY
                ? t('setup.currency.continue')
                : t('setup.currency.continueWith', { code: selected })
            }
            onPress={() => update({ step: 'categories' })}
            testID="setup-continue"
          />
          {services.loadSampleData && (
            <View style={styles.center}>
              <LinkButton
                icon="flask-conical"
                label={t('setup.currency.sampleData')}
                onPress={() => void services.loadSampleData?.()}
                testID="setup-sample-data"
              />
            </View>
          )}
        </>
      }
    >
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('setup.currency.search')}
        icon="search"
        maxLength={30}
        testID="currency-search"
      />
      {needle ? (
        <View style={styles.section}>
          <SectionLabel>{t('setup.currency.results')}</SectionLabel>
          {matches.length > 0 && list(matches)}
          <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
            {t('setup.currency.noMatch')}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.section}>
            <SectionLabel>{t('setup.currency.suggested')}</SectionLabel>
            {list(named.filter((c) => SUGGESTED.includes(c.code)))}
          </View>
          <View style={styles.section}>
            <SectionLabel>{t('setup.currency.all')}</SectionLabel>
            {list(rest)}
          </View>
        </>
      )}
    </StepLayout>
  );
}

type CurrencyRowProps = {
  code: CurrencyCode;
  name: string;
  symbol: string;
  selected: boolean;
  onPress: () => void;
};

function CurrencyRow({ code, name, symbol, selected, onPress }: CurrencyRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${name}, ${code}`}
      onPress={onPress}
      testID={`currency-${code}`}
      style={[styles.row, selected && { backgroundColor: colors.accentSoft }]}
    >
      <View style={[styles.symbol, { backgroundColor: selected ? colors.accent : colors.fieldBg }]}>
        <Text
          style={[typography.headline, { color: selected ? colors.onColor : colors.textSecondary }]}
        >
          {symbol}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.textPrimary }]}>{name}</Text>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>{code}</Text>
      </View>
      <Icon
        name={selected ? 'circle-check' : 'circle'}
        size={22}
        color={selected ? colors.accent : colors.textTertiary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    gap: spacing.md,
  },
  center: {
    alignSelf: 'center',
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: 60,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
  },
  symbol: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
