import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import type { Money } from '@/domain/money';
import { amountInputText, formatAmount, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  HeaderButton,
  KeyboardDoneBar,
  LinkButton,
  Notice,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

/**
 * Flow 5 D · Edit statement amount: override this statement's To pay (the first statement after
 * setup, or when the bank adds something). Only this statement; the next is calculated again.
 */
export function StatementAmountSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const status = useObservable(services.ledger.cardStatus(id, services.calendar.today()));
  const [text, setText] = useState<string | null>(null);
  if (!status) return null;

  const { statement } = status;
  const value = text ?? amountInputText(statement.toPay);
  const typed = parseAmountInput(value, statement.toPay.currency);
  const money = (amount: Money) => formatAmount(amount, 'negativeOnly');

  async function save(amount: Money | null) {
    await services.setStatementAmount(id, statement.closedOn, amount);
    router.back();
    toast.show({ message: t('cards.amountSaved') });
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="statement-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('cards.thisStatement')}
        </Text>
        <HeaderButton
          label={t('edit.save')}
          bold
          disabled={!typed}
          onPress={() => void save(typed)}
          testID="statement-save"
        />
      </View>
      <View style={styles.content}>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('cards.toPayThisStatement')}
        </Text>
        <AmountInput
          value={value}
          onChangeText={setText}
          currency={statement.toPay.currency}
          accessibilityLabel={t('cards.toPayThisStatement')}
          autoFocus
          testID="statement-amount"
        />
        <Text style={[typography.subhead, { color: colors.textTertiary }]}>
          {statement.msiDue.amountMinor > 0
            ? t('cards.calculatedMsi', {
                amount: money(statement.calculated),
                charges: money(statement.charges),
                msi: money(statement.msiDue),
              })
            : t('cards.calculated', { amount: money(statement.calculated) })}
        </Text>
        <Notice text={t('cards.nextBack')} />
        {statement.overridden && (
          <LinkButton
            icon="rotate-ccw"
            label={t('cards.useCalculated')}
            onPress={() => void save(null)}
            testID="statement-use-calculated"
          />
        )}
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
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
  },
});
