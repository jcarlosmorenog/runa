import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useT } from '@/shared/i18n';
import {
  AmountInput,
  CategoryIcon,
  Chip,
  ExchangeAmountField,
  FeeField,
  LinkButton,
  Notice,
  PickerField,
  RatePill,
  RoundIconButton,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import type { useTransferForm } from '../hooks/use-transfer-form';
import { CardPaymentChips } from './card-payment-chips';

type Form = ReturnType<typeof useTransferForm>;

const pickFrom = () => router.push({ pathname: '/pick-account', params: { side: 'from' } });
const pickTo = () => router.push({ pathname: '/pick-account', params: { side: 'to' } });

/** Transfer and card payment (Flow 3 A, B): amount, From ⇄ To, fee, label. */
export function TransferFields({ form, focusKey = 0 }: { form: Form; focusKey?: number }) {
  const { t } = useT();
  const { draft, from, to } = form;
  if (!from) return null;

  if (form.exchange && to) return <ExchangeFields form={form} />;

  return (
    <>
      <AmountInput
        value={draft.amountText}
        onChangeText={draft.setAmountText}
        currency={from.currency}
        accessibilityLabel={t('quickAdd.amount')}
        key={focusKey}
        autoFocus={focusKey > 0}
        testID="amount"
      />
      <View style={styles.fromTo}>
        <PickerField
          label={t('quickAdd.from')}
          value={from.name}
          subtitle={`${t(`pickers.accountType.${from.type}`)} · ${from.currency}`}
          placeholder={t('quickAdd.choose')}
          leading={<CategoryIcon icon={from.icon} color={from.color} size="small" />}
          onPress={pickFrom}
          testID="pick-from"
        />
        <View style={styles.swap}>
          <RoundIconButton
            icon="arrow-left-right"
            label={t('quickAdd.swap')}
            onPress={form.swap}
            accent
            testID="swap"
          />
        </View>
        <PickerField
          label={t('quickAdd.to')}
          value={to?.name}
          subtitle={to && `${t(`pickers.accountType.${to.type}`)} · ${to.currency}`}
          placeholder={t('quickAdd.choose')}
          leading={to && <CategoryIcon icon={to.icon} color={to.color} size="small" />}
          onPress={pickTo}
          testID="pick-to"
        />
      </View>
      {to?.type === 'credit_card' && (
        <CardPaymentChips
          cardId={to.id}
          cardName={to.name}
          amountText={draft.amountText}
          setAmountText={draft.setAmountText}
        />
      )}
      <FeeAndLabel form={form} />
    </>
  );
}

/** Exchange (Flow 3 C): You send · rate · You receive, accounts as chips. */
function ExchangeFields({ form }: { form: Form }) {
  const { t } = useT();
  const { draft, from, to, exchange } = form;
  if (!from || !to || !exchange) return null;
  return (
    <>
      <ExchangeAmountField
        caption={t('quickAdd.youSend')}
        value={draft.amountText}
        onChangeText={draft.setAmountText}
        account={from}
        accountLabel={t('quickAdd.from')}
        onPressAccount={pickFrom}
        testID="send"
      />
      <View style={styles.rateRow}>
        <RoundIconButton
          icon="arrow-up-down"
          label={t('quickAdd.swap')}
          onPress={form.swap}
          accent
          size={34}
          testID="swap"
        />
        <RatePill
          rate={exchange.rate ?? '—'}
          tag={t('quickAdd.calculated')}
          reference={exchange.reference}
          testID="rate"
        />
      </View>
      <ExchangeAmountField
        caption={t('quickAdd.youReceive')}
        value={draft.receivedText}
        onChangeText={draft.setReceivedText}
        estimate={exchange.estimate}
        estimateHint={t('quickAdd.estimated')}
        account={to}
        accountLabel={t('quickAdd.to')}
        onPressAccount={pickTo}
        testID="receive"
      />
      {exchange.warning && <Notice tone="warning" text={exchange.warning} testID="rate-warning" />}
      <FeeAndLabel form={form} />
    </>
  );
}

function FeeAndLabel({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t } = useT();
  const { draft, from, label } = form;
  if (!from) return null;
  return (
    <>
      {draft.feeOpen ? (
        <View style={styles.fee}>
          <FeeField
            label={t('quickAdd.fee')}
            value={draft.feeText}
            onChangeText={draft.setFeeText}
            currency={from.currency}
            removeLabel={t('quickAdd.removeFee')}
            onRemove={() => draft.setFeeOpen(false)}
            testID="fee"
          />
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('quickAdd.feeCaption')}
          </Text>
          {form.feeSummary && <Notice text={form.feeSummary} />}
        </View>
      ) : (
        <LinkButton
          icon="circle-plus"
          label={t('quickAdd.addFee')}
          onPress={() => draft.setFeeOpen(true)}
          testID="add-fee"
        />
      )}
      <Chip
        label={label?.name ?? t('quickAdd.noLabel')}
        tile={label ? { icon: label.icon, color: label.color } : undefined}
        tag={form.labelIsAuto ? t('quickAdd.auto') : undefined}
        accessibilityLabel={`${t('quickAdd.label')}, ${label?.name ?? t('quickAdd.noLabel')}`}
        onPress={() => router.push('/pick-label')}
        testID="pick-label"
      />
    </>
  );
}

const styles = StyleSheet.create({
  fromTo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  swap: {
    height: 52,
    justifyContent: 'center',
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  fee: {
    gap: spacing.sm,
  },
});
