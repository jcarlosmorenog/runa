import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { type Money, negate, subtract } from '@/domain/money';
import { formatAmount, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  AmountText,
  Button,
  HeaderButton,
  KeyboardDoneBar,
  Notice,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

/**
 * Flow 5 H: type the real balance; the difference is previewed and recorded as a Balance
 * Adjustment (never in Net balance). For a card, the real amount owed.
 */
export function AdjustBalanceSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useObservable(services.ledger.account(id));
  const [text, setText] = useState('');
  if (!detail) return null;

  const { account, balance } = detail;
  const isCard = account.type === 'credit_card';
  const typed = parseAmountInput(text, account.currency);
  // A card's balance is what's owed, typed as a positive amount.
  const real: Money | null = typed ? (isCard ? negate(typed) : typed) : null;
  const difference = real ? subtract(real, balance) : null;

  async function adjust() {
    if (!real) return;
    const adjustment = await services.adjustBalance(id, real);
    router.back();
    if (adjustment) {
      toast.show({
        message: t('accounts.adjusted'),
        icon: 'sliders-horizontal',
        action: {
          label: t('quickAdd.undo'),
          onPress: () => void services.deleteEntry(adjustment.id),
        },
      });
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="adjust-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('accounts.adjustTitle')}
        </Text>
        <View style={styles.spacer} />
      </View>
      <View style={styles.content}>
        <View style={styles.row}>
          <Text style={[typography.body, styles.flex, { color: colors.textSecondary }]}>
            {t('accounts.inRuna')}
          </Text>
          <AmountText
            value={isCard ? negate(balance) : balance}
            sign="negativeOnly"
            colored={false}
          />
        </View>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t(isCard ? 'accounts.realOwed' : 'accounts.realBalance')}
        </Text>
        <AmountInput
          value={text}
          onChangeText={setText}
          currency={account.currency}
          accessibilityLabel={t(isCard ? 'accounts.realOwed' : 'accounts.realBalance')}
          autoFocus
          testID="adjust-amount"
        />
        {difference && (
          <Notice
            text={
              difference.amountMinor === 0
                ? t('accounts.adjustSame')
                : t('accounts.adjustPreview', {
                    amount: formatAmount(isCard ? negate(difference) : difference),
                  })
            }
            testID="adjust-preview"
          />
        )}
        <Button
          label={t('accounts.adjust')}
          icon="check"
          disabled={!difference || difference.amountMinor === 0}
          onPress={() => void adjust()}
          testID="adjust-confirm"
        />
      </View>
      <KeyboardDoneBar label={t('pickers.done')} />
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
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
});
