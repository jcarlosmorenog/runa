import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { DomainError } from '@/domain/errors';
import type { Transaction } from '@/domain/ledger';
import { type Money, money } from '@/domain/money';
import { dateOfDay, dayOfDate, formatDay } from '@/shared/format';
import { useMaskedAmounts } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  Button,
  CategoryIcon,
  DateTimeField,
  DetailRow,
  FormField,
  HeaderButton,
  Icon,
  KeyboardDoneBar,
  Notice,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

/** Flow 6 H · Purchase detail: what changed, links to the asset and loan, date, description, Delete. */
export function PurchaseSheet() {
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const stored = useObservable(services.ledger.transaction(id));
  return stored ? <PurchaseDetail purchase={stored.transaction} /> : null;
}

function PurchaseDetail({ purchase }: { purchase: Transaction }) {
  const { formatAmount } = useMaskedAmounts();
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const [day, setDay] = useState(purchase.occurredOn);
  const [description, setDescription] = useState(purchase.description);
  const changed = day !== purchase.occurredOn || description.trim() !== purchase.description;

  // One row per account, plus the fees together (Flow 6 F "What changes").
  const byAccount = new Map<string, number>();
  let fees = 0;
  for (const p of purchase.postings) {
    if (p.role === 'fee') fees += p.amount.amountMinor;
    else if (p.ref.type === 'account') {
      byAccount.set(p.ref.id, (byAccount.get(p.ref.id) ?? 0) + p.amount.amountMinor);
    }
  }
  const currency = purchase.postings[0]!.amount.currency;
  const accountOf = (accountId: string) =>
    balances.find((b) => b.account.id === accountId)?.account;
  const asset = [...byAccount.keys()].map(accountOf).find((a) => a?.type === 'asset');
  const loan = [...byAccount.keys()].map(accountOf).find((a) => a?.type === 'loan');

  async function save() {
    await services.updatePurchase(purchase.id, { occurredOn: day, description });
    router.back();
    toast.show({ message: t('edit.saved'), icon: 'check' });
  }

  function remove() {
    Alert.alert(t('purchase.deleteTitle'), t('purchase.deleteMessage'), [
      { text: t('edit.cancel'), style: 'cancel' },
      {
        text: t('purchase.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await services.deletePurchase(purchase.id);
            router.back();
            toast.show({ message: t('purchase.removed'), icon: 'trash' });
          } catch (error) {
            if (!(error instanceof DomainError) || error.code !== 'has_entries') throw error;
            Alert.alert(t('purchase.deleteBlockedTitle'), t('purchase.deleteBlocked'));
          }
        },
      },
    ]);
  }

  const open = (accountId: string) => {
    router.back();
    router.navigate({ pathname: '/accounts/[id]', params: { id: accountId } });
  };
  const row = (key: string, icon: string, color: string, title: string, amount: Money) => (
    <View key={key} style={styles.row} accessible testID={`purchase-detail-${key}`}>
      <CategoryIcon icon={icon} color={color} size="small" />
      <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>{title}</Text>
      <Text
        style={[
          typography.amountRow,
          { color: amount.amountMinor < 0 ? colors.expense : colors.income },
        ]}
      >
        {formatAmount(amount, 'exceptZero')}
      </Text>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="purchase-detail-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('purchase.title')}
        </Text>
        <HeaderButton
          label={t('edit.save')}
          bold
          disabled={!changed}
          onPress={() => void save()}
          testID="purchase-detail-save"
        />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        style={styles.flex}
        contentContainerStyle={styles.content}
        testID="purchase-detail"
      >
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('purchase.detailDate', { date: formatDay(purchase.occurredOn, language) })}
        </Text>
        <View style={[styles.card, { borderColor: colors.border }]}>
          <Text style={[typography.label, styles.cardHead, { color: colors.textSecondary }]}>
            {t('purchase.whatChanges')}
          </Text>
          {[...byAccount.entries()].map(([accountId, minor]) => {
            const account = accountOf(accountId);
            return row(
              accountId,
              account?.icon ?? 'gem',
              account?.color ?? 'gray',
              account?.name ?? '—',
              money(minor, currency),
            );
          })}
          {fees > 0 &&
            row('fees', 'receipt-text', 'gray', t('purchase.feesRow'), money(-fees, currency))}
        </View>
        {[asset, loan].map(
          (account) =>
            account && (
              <Pressable
                key={account.id}
                accessibilityRole="link"
                onPress={() => open(account.id)}
                style={[styles.link, { backgroundColor: colors.fieldBg }]}
                testID={`purchase-open-${account.type}`}
              >
                <Text style={[typography.body, styles.flex, { color: colors.accent }]}>
                  {t('purchase.open', { name: account.name })}
                </Text>
                <Icon name="chevron-right" size={16} color={colors.textTertiary} />
              </Pressable>
            ),
        )}
        <View style={[styles.fields, { backgroundColor: colors.fieldBg }]}>
          <DetailRow icon="calendar-range" label={t('purchase.date')}>
            <DateTimeField
              mode="date"
              value={dateOfDay(day)}
              label={t('purchase.date')}
              onChange={(value) => {
                const picked = dayOfDate(value);
                setDay(picked > services.calendar.today() ? services.calendar.today() : picked);
              }}
              testID="purchase-detail-date"
            />
          </DetailRow>
        </View>
        <FormField label={t('purchase.description')} flex={0}>
          <TextField
            value={description}
            onChangeText={setDescription}
            placeholder={t('purchase.descriptionPlaceholder')}
            maxLength={80}
            testID="purchase-detail-description"
          />
        </FormField>
        <Notice text={t('purchase.amountsCaption')} />
        <Button
          label={t('purchase.delete')}
          icon="trash"
          variant="danger"
          onPress={remove}
          testID="purchase-delete"
        />
      </ScrollView>
      <KeyboardDoneBar label={t('pickers.done')} testID="keyboard-done-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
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
    paddingBottom: 48,
  },
  card: {
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  cardHead: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.gutter,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  fields: {
    borderRadius: radius.field,
  },
});
