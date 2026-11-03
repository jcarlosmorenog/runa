import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { AccountGroupKey } from '@/domain/finance';
import { type CurrencyCode, type Money, money } from '@/domain/money';
import type { InsightsView } from '@/domain/ports';
import { useT } from '@/shared/i18n';
import { AmountText, radius, spacing, typography, useTheme } from '@/ui';

import { useInsightsStore } from '../state/insights-store';

/** Flow 8 E · Original: balances summed per currency (base first), no conversion. */
export function byCurrency(balances: readonly Money[], base: CurrencyCode): Money[] {
  const sums = new Map<CurrencyCode, number>();
  for (const balance of balances) {
    sums.set(balance.currency, (sums.get(balance.currency) ?? 0) + balance.amountMinor);
  }
  // Currencies at zero add nothing; an empty group still reads 0.00 in the base currency.
  const lines = [...sums]
    .filter(([, minor]) => minor !== 0)
    .sort(([a], [b]) => (a === base ? -1 : b === base ? 1 : a.localeCompare(b)))
    .map(([code, minor]) => money(minor, code));
  return lines.length > 0 ? lines : [money(0, base)];
}

const DEBT: readonly AccountGroupKey[] = ['credit_cards', 'loans'];

/** Net worth, assets or debt per currency, from the accounts' own balances. */
export function originalTotals(
  view: InsightsView,
  part: 'all' | 'assets' | 'debt',
  keys?: readonly AccountGroupKey[],
) {
  const groups = view.netWorth.groups.filter(
    (g) =>
      (!keys || keys.includes(g.key)) &&
      (part === 'all' || (part === 'debt') === DEBT.includes(g.key)),
  );
  return byCurrency(
    groups.flatMap((g) => g.rows.map((r) => r.balance)),
    view.netWorth.total.currency,
  );
}

/** One line per currency ("MXN 830,540.00 · USD 12,000.00" as two lines). */
export function Amounts({
  values,
  size = 'row',
  testID,
}: {
  values: readonly Money[];
  size?: 'hero' | 'tile' | 'row';
  testID?: string;
}) {
  return (
    <View style={styles.amounts} testID={testID}>
      {values.map((value) => (
        <AmountText
          key={value.currency}
          value={value}
          size={size}
          sign="negativeOnly"
          colored={false}
          code="after"
        />
      ))}
    </View>
  );
}

/** The currency filter chip of This month / By category in Original (MXN · USD). */
export function useOriginalCurrency(currencies: readonly CurrencyCode[]) {
  const chosen = useInsightsStore((s) => s.currency);
  return chosen && currencies.includes(chosen) ? chosen : (currencies[0] ?? null);
}

export function CurrencyChips({ currencies }: { currencies: readonly CurrencyCode[] }) {
  const { colors } = useTheme();
  const { t } = useT();
  const current = useOriginalCurrency(currencies);
  if (currencies.length < 2) return null;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup">
      {currencies.map((code) => {
        const selected = code === current;
        return (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityLabel={t('insights.currencyChip', { code })}
            accessibilityState={{ selected }}
            onPress={() => useInsightsStore.getState().setCurrency(code)}
            style={[
              styles.chip,
              { backgroundColor: selected ? colors.textPrimary : colors.fieldBg },
            ]}
            testID={`insights-currency-${code}`}
          >
            <Text
              style={[typography.badge, { color: selected ? colors.surface : colors.textPrimary }]}
            >
              {code}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  amounts: {
    alignItems: 'flex-end',
    gap: 2,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chip: {
    minWidth: 52,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
});
