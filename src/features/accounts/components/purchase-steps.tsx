import { ActionSheetIOS, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ASSET_KIND_ICON } from '@/application/assets';
import type { AssetKind } from '@/domain/accounts';
import type { Money } from '@/domain/money';
import { ACCOUNT_FORM_CURRENCIES } from '@/shared/account-form';
import {
  dateOfDay,
  dayOfDate,
  formatAmount,
  formatDay,
  formatDayMonth,
  formatWholeAmount,
} from '@/shared/format';
import { useT } from '@/shared/i18n';
import {
  AmountInput,
  CategoryIcon,
  DateTimeField,
  DetailRow,
  FieldError,
  FormField,
  Icon,
  Notice,
  SegmentedControl,
  TextField,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import {
  type PayMode,
  TERM_CHIPS,
  type useAssetPurchaseForm,
} from '../hooks/use-asset-purchase-form';

type Form = ReturnType<typeof useAssetPurchaseForm>;

const money = (m: Money) => `${m.currency} ${formatAmount(m, 'negativeOnly')}`;
const KINDS = [
  { kind: 'vehicle', label: 'purchase.kindVehicle', hint: 'purchase.kindVehicleHint' },
  { kind: 'real_estate', label: 'purchase.kindRealEstate', hint: 'purchase.kindRealEstateHint' },
  { kind: 'other', label: 'purchase.kindOther', hint: 'purchase.kindOtherHint' },
] as const satisfies readonly { kind: AssetKind; label: string; hint: string }[];
const PLACEHOLDER = {
  vehicle: 'purchase.placeholderVehicle',
  real_estate: 'purchase.placeholderRealEstate',
  other: 'purchase.placeholderOther',
  lending: 'purchase.placeholderOther',
} as const;

/** Step 1 · What you bought: kind, name, price + currency, purchase date (Flow 6 B). */
export function WhatStep({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t } = useT();
  const w = form.what;
  return (
    <>
      <View accessibilityRole="radiogroup" style={styles.tiles}>
        {KINDS.map((k) => {
          const selected = w.kind === k.kind;
          return (
            <Pressable
              key={k.kind}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${t(k.label)}, ${t(k.hint)}`}
              onPress={() => w.setKind(k.kind)}
              style={[
                styles.tile,
                {
                  borderColor: selected ? colors.accent : colors.border,
                  backgroundColor: selected ? colors.accentSoft : colors.surface,
                },
              ]}
              testID={`purchase-kind-${k.kind}`}
            >
              <CategoryIcon icon={ASSET_KIND_ICON[k.kind]} color={selected ? 'green' : 'gray'} />
              <Text
                style={[
                  typography.callout,
                  { color: selected ? colors.accent : colors.textPrimary },
                ]}
              >
                {t(k.label)}
              </Text>
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>{t(k.hint)}</Text>
            </Pressable>
          );
        })}
      </View>
      <Notice text={t('purchase.stocksNote')} />
      <FormField label={t('purchase.name')} flex={0}>
        <TextField
          value={w.name}
          onChangeText={w.setName}
          placeholder={t(PLACEHOLDER[w.kind])}
          maxLength={40}
          testID="purchase-name"
        />
      </FormField>
      <FormField label={t('purchase.price')} flex={0}>
        <AmountInput
          value={w.priceText}
          onChangeText={w.setPriceText}
          currency={w.currency}
          accessibilityLabel={t('purchase.price')}
          testID="purchase-price"
        />
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('purchase.priceCaption')}
        </Text>
        <SegmentedControl
          options={ACCOUNT_FORM_CURRENCIES.map((code) => ({ value: code, label: code }))}
          value={w.currency}
          onChange={w.setCurrency}
          testID="purchase-currency"
        />
      </FormField>
      <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
        <DetailRow
          icon="calendar-range"
          label={t('purchase.date')}
          error={form.errors.future ? t('purchase.futureDate') : undefined}
        >
          <DateTimeField
            mode="date"
            value={dateOfDay(w.purchasedOn)}
            label={t('purchase.date')}
            onChange={(value) => w.setPurchasedOn(dayOfDate(value))}
            testID="purchase-date"
          />
        </DetailRow>
      </View>
    </>
  );
}

/** Step 2 · How you paid: savings + loan, loan only or paid in full (Flow 6 C). */
export function HowStep({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t } = useT();
  const h = form.how;
  const currency = form.what.currency;

  function chooseFrom() {
    const options = [
      ...h.sources.map((b) => b.account.name),
      t('purchase.noFrom'),
      t('edit.cancel'),
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('purchase.from'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index < h.sources.length) h.setFrom(h.sources[index]!.account.id);
        else if (index === h.sources.length) h.setFrom(null);
      },
    );
  }

  const fromCard = (title: string) => (
    <View style={[styles.payCard, { borderColor: colors.border }]}>
      <Text style={[typography.callout, { color: colors.textPrimary }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
        <DetailRow
          icon="landmark"
          label={t('purchase.from')}
          value={
            h.from
              ? `${h.from.account.name} · ${formatAmount(h.from.balance, 'negativeOnly')}`
              : t('purchase.noFrom')
          }
          onPress={chooseFrom}
          testID="purchase-from"
        />
      </View>
      <FormField label={t('purchase.amount')} flex={0}>
        <AmountInput
          value={h.downText}
          onChangeText={h.setDownText}
          currency={currency}
          placeholder={
            h.pay === 'full' && form.what.price
              ? formatAmount(form.what.price, 'negativeOnly')
              : '0.00'
          }
          accessibilityLabel={title}
          testID="purchase-down"
        />
      </FormField>
      {h.balanceAfter && h.balanceAfter.amountMinor < 0 && (
        <Notice
          tone="warning"
          text={t('purchase.lowBalance', {
            name: h.from!.account.name,
            amount: formatAmount(h.balanceAfter, 'negativeOnly'),
          })}
        />
      )}
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {t('purchase.fromCaption')}
      </Text>
    </View>
  );

  return (
    <>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {t('purchase.howQuestion')}
      </Text>
      <SegmentedControl<PayMode>
        options={[
          { value: 'savings_loan', label: t('purchase.paySavingsLoan') },
          { value: 'loan_only', label: t('purchase.payLoanOnly') },
          { value: 'full', label: t('purchase.payFull') },
        ]}
        value={h.pay}
        onChange={h.setPay}
        testID="purchase-pay"
      />
      {h.pay !== 'loan_only' &&
        fromCard(t(h.pay === 'full' ? 'purchase.paidFrom' : 'purchase.downPayment'))}
      {h.pay !== 'full' && (
        <View style={[styles.payCard, { borderColor: colors.border }]}>
          <Text style={[typography.callout, { color: colors.textPrimary }]}>
            {t('purchase.stepLoan')}
          </Text>
          <FormField label={t('purchase.loanAmount')} flex={0}>
            <AmountInput
              value={h.loanText}
              onChangeText={h.setLoanText}
              currency={currency}
              placeholder={h.loanEstimate ? formatAmount(h.loanEstimate, 'negativeOnly') : '0.00'}
              accessibilityLabel={t('purchase.loanAmount')}
              testID="purchase-loan-amount"
            />
          </FormField>
        </View>
      )}
    </>
  );
}

/** The Covered bar (Flow 6 C): down payment + loan against the price; Next waits for a match. */
export function CoveredBar({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t } = useT();
  const h = form.how;
  const price = form.what.price;
  if (!price) return null;
  const tone =
    h.state === 'covered' ? colors.income : h.state === 'missing' ? colors.warning : colors.expense;
  const label =
    h.state === 'covered'
      ? t('purchase.covered', {
          amount: money(h.covered),
          price: formatAmount(price, 'negativeOnly'),
        })
      : t(h.state === 'missing' ? 'purchase.missing' : 'purchase.over', { amount: money(h.gap) });
  const total = Math.max(price.amountMinor, h.covered.amountMinor, 1);
  const savings = h.down?.amountMinor ?? 0;
  const loan = h.loanAmount?.amountMinor ?? 0;
  return (
    <View
      accessible
      accessibilityLabel={
        h.state === 'covered'
          ? t('purchase.coveredA11y', { amount: money(h.covered), price: money(price) })
          : label
      }
      style={styles.covered}
      testID="purchase-covered"
    >
      <View style={styles.coveredHead}>
        <Icon
          name={
            h.state === 'covered'
              ? 'circle-check'
              : h.state === 'missing'
                ? 'circle-alert'
                : 'triangle-alert'
          }
          size={14}
          color={tone}
        />
        <Text style={[typography.subhead, { color: tone, fontWeight: '700' }]}>{label}</Text>
      </View>
      <View style={[styles.bar, { backgroundColor: colors.border }]}>
        {savings > 0 && <View style={{ flex: savings / total, backgroundColor: colors.accent }} />}
        {loan > 0 && <View style={{ flex: loan / total, backgroundColor: colors.expense }} />}
        <View style={{ flex: Math.max(0, 1 - (savings + loan) / total) }} />
      </View>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {t('purchase.barLabels', {
          savings: formatWholeAmount({ ...price, amountMinor: savings }),
          loan: formatWholeAmount({ ...price, amountMinor: loan }),
        })}
      </Text>
    </View>
  );
}

/** Step 3 · Loan: name, lender, rate, VAT, term, first payment, Pay from + preview (Flow 6 D). */
export function LoanStep({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const l = form.loan;
  const sources = form.how.sources;

  function choosePayFrom() {
    const options = [
      ...sources.map((b) => b.account.name),
      t('purchase.noPayFrom'),
      t('edit.cancel'),
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('purchase.payFrom'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index < sources.length) l.setPayFrom(sources[index]!.account.id);
        else if (index === sources.length) l.setPayFrom(null);
      },
    );
  }

  return (
    <>
      <View style={styles.pair}>
        <FormField label={t('purchase.name')} flex={2}>
          <TextField
            value={l.name}
            onChangeText={l.setName}
            placeholder=""
            maxLength={40}
            testID="purchase-loan-name"
          />
        </FormField>
        <FormField label={t('purchase.lender')} hint={t('accountForm.optional')}>
          <TextField
            value={l.lender}
            onChangeText={l.setLender}
            placeholder="BBVA"
            maxLength={40}
            testID="purchase-lender"
          />
        </FormField>
      </View>
      <View style={styles.readRow}>
        <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
          {t('purchase.loanAmountRead')}
        </Text>
        <Text
          style={[typography.amountRow, { color: colors.textPrimary }]}
          testID="purchase-loan-read"
        >
          {l.amount
            ? l.financed.amountMinor > 0
              ? t('purchase.loanWithFees', {
                  amount: money(l.amount),
                  fees: formatAmount(l.financed, 'negativeOnly'),
                })
              : money(l.amount)
            : '—'}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => form.edit('how')} hitSlop={8}>
          <Text style={[typography.body, { color: colors.accent }]}>{t('purchase.change')}</Text>
        </Pressable>
      </View>
      <FormField label={t('purchase.rate')} flex={0}>
        <View style={styles.suffixed}>
          <View style={styles.flex}>
            <TextField
              value={l.rateText}
              onChangeText={l.setRateText}
              placeholder="12.5"
              keyboardType="decimal-pad"
              maxLength={6}
              testID="purchase-rate"
            />
          </View>
          <Text style={[typography.field, { color: colors.textSecondary }]}>%</Text>
        </View>
        <Text style={[typography.subhead, { color: colors.textSecondary }]}>
          {t('purchase.rateCaption')}
        </Text>
      </FormField>
      <View style={[styles.toggle, { backgroundColor: colors.fieldBg }]}>
        <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
          {t('purchase.vat')}
        </Text>
        <Switch
          value={l.vat}
          onValueChange={l.setVat}
          trackColor={{ true: colors.accent }}
          accessibilityLabel={t('purchase.vat')}
          testID="purchase-vat"
        />
      </View>
      <FormField label={t('purchase.term')} flex={0}>
        <View accessibilityRole="radiogroup" style={styles.chips}>
          {[...TERM_CHIPS, 'custom' as const].map((value) => {
            const selected = l.months === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => l.setMonths(value)}
                style={[
                  styles.chip,
                  { backgroundColor: selected ? colors.textPrimary : colors.fieldBg },
                ]}
                testID={`purchase-term-${value}`}
              >
                <Text
                  style={[
                    typography.field,
                    { color: selected ? colors.surface : colors.textPrimary },
                  ]}
                >
                  {value === 'custom' ? t('purchase.custom') : value}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {l.months === 'custom' && (
          <TextField
            value={l.customText}
            onChangeText={l.setCustomText}
            placeholder={t('purchase.customMonths')}
            keyboardType="number-pad"
            maxLength={3}
            testID="purchase-term-months"
          />
        )}
        {form.errors.term && l.months === 'custom' && (
          <FieldError text={t('purchase.termRequired')} />
        )}
      </FormField>
      <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
        <DetailRow
          icon="calendar-range"
          label={t('purchase.firstPayment')}
          error={form.errors.first ? t('purchase.firstAfter') : undefined}
        >
          <DateTimeField
            mode="date"
            value={dateOfDay(l.firstPaymentOn)}
            label={t('purchase.firstPayment')}
            onChange={(value) => l.setFirstPaymentOn(dayOfDate(value))}
            testID="purchase-first"
          />
        </DetailRow>
        <DetailRow
          icon="landmark"
          label={t('purchase.payFrom')}
          value={l.payFromAccount?.name ?? t('purchase.noPayFrom')}
          onPress={choosePayFrom}
          testID="purchase-pay-from"
        />
      </View>
      {l.preview && (
        <View
          style={[styles.preview, { backgroundColor: colors.accentSoft }]}
          testID="purchase-preview"
        >
          <Text style={[typography.body, { color: colors.textPrimary }]}>
            {t('purchase.preview', {
              amount: money(l.preview.payment),
              count: l.preview.count,
              date: formatDay(l.preview.last, language),
            })}
          </Text>
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('purchase.previewInterest', { amount: money(l.preview.cost) })}
          </Text>
          {l.preview.rows.map((row) => (
            <Text key={row.number} style={[typography.subhead, { color: colors.textSecondary }]}>
              {t('purchase.previewRow', {
                date: formatDay(row.dueOn, language),
                principal: formatAmount(row.principal, 'negativeOnly'),
                interest: formatAmount(row.interest, 'negativeOnly'),
                vat: formatAmount(row.vat, 'negativeOnly'),
              })}
            </Text>
          ))}
          {l.preview.due.length > 0 && (
            <View style={styles.due} testID="purchase-due">
              <Notice
                tone="warning"
                text={t('purchase.dueList', {
                  count: l.preview.due.length,
                  dates: l.preview.due.map((d) => formatDayMonth(d, language)).join(', '),
                })}
              />
              <SegmentedControl
                options={[
                  { value: 'confirm', label: t('purchase.dueToConfirm') },
                  { value: 'paid', label: t('purchase.duePaid') },
                ]}
                value={l.paidOutside ? 'paid' : 'confirm'}
                onChange={(value) => l.setPaidOutside(value === 'paid')}
                testID="purchase-due-choice"
              />
            </View>
          )}
        </View>
      )}
      <Notice text={t('purchase.previewHint')} />
    </>
  );
}

/** Step 4 · Fees (optional): name, amount, paid from an account or added to the loan (Flow 6 E). */
export function FeesStep({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t } = useT();
  const f = form.fees;
  const sources = form.how.sources;

  function chooseAccount(key: number) {
    const options = [...sources.map((b) => b.account.name), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('purchase.from'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = sources[index];
        if (picked) f.update(key, { fromId: picked.account.id });
      },
    );
  }

  return (
    <>
      {f.rows.length === 0 && (
        <Text style={[typography.body, { color: colors.textSecondary }]}>
          {t('purchase.feesEmpty')}
        </Text>
      )}
      {f.rows.map(({ row, toLoan, account }, index) => (
        <View
          key={row.key}
          style={[styles.feeCard, { borderColor: colors.border }]}
          testID={`purchase-fee-${index}`}
        >
          <View style={styles.feeHead}>
            <View style={styles.flex}>
              <FormField label={t('purchase.feeName')} flex={0}>
                <TextField
                  value={row.name}
                  onChangeText={(name) => f.update(row.key, { name })}
                  placeholder={t('purchase.feeDefault')}
                  maxLength={40}
                  testID={`purchase-fee-name-${index}`}
                />
              </FormField>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('purchase.removeFee')}
              onPress={() => f.remove(row.key)}
              hitSlop={8}
              testID={`purchase-fee-remove-${index}`}
            >
              <Icon name="trash" size={18} color={colors.expense} />
            </Pressable>
          </View>
          <FormField label={t('purchase.feeAmount')} flex={0}>
            <AmountInput
              value={row.amountText}
              onChangeText={(amountText) => f.update(row.key, { amountText })}
              currency={form.what.currency}
              compact
              accessibilityLabel={t('purchase.feeAmount')}
              testID={`purchase-fee-amount-${index}`}
            />
          </FormField>
          {f.canFinance && (
            <SegmentedControl<'account' | 'loan'>
              options={[
                { value: 'account', label: t('purchase.feeFromAccount') },
                { value: 'loan', label: t('purchase.feeToLoan') },
              ]}
              value={toLoan ? 'loan' : 'account'}
              onChange={(paid) => f.update(row.key, { paid })}
              testID={`purchase-fee-paid-${index}`}
            />
          )}
          {!toLoan && (
            <View style={[styles.card, { backgroundColor: colors.fieldBg }]}>
              <DetailRow
                icon="landmark"
                label={t('purchase.from')}
                value={account?.name ?? '—'}
                onPress={() => chooseAccount(row.key)}
                testID={`purchase-fee-from-${index}`}
              />
            </View>
          )}
        </View>
      ))}
      {f.canAdd && (
        <Pressable
          accessibilityRole="button"
          onPress={() => f.add(t('purchase.feeDefault'))}
          style={styles.addFee}
          testID="purchase-add-fee"
        >
          <Icon name="circle-plus" size={18} color={colors.accent} />
          <Text style={[typography.body, { color: colors.accent }]}>
            {t(f.rows.length ? 'purchase.addAnotherFee' : 'purchase.addFee')}
          </Text>
        </Pressable>
      )}
      <Notice text={t('purchase.feesCaption')} />
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>
        {t('purchase.feesFootnote')}
      </Text>
    </>
  );
}

/** Step 5 · Review: the sentence, what changes per account, the loan plan (Flow 6 F). */
export function ReviewStep({ form }: { form: Form }) {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { what, how, loan } = form;
  const price = what.price!;
  const date = formatDay(what.purchasedOn, language);
  const parts = [
    how.down && how.down.amountMinor > 0
      ? how.from
        ? t('purchase.summaryFrom', {
            amount: formatAmount(how.down, 'negativeOnly'),
            account: how.from.account.name,
          })
        : t('purchase.summarySavings', { amount: formatAmount(how.down, 'negativeOnly') })
      : null,
    how.pay !== 'full' && how.loanAmount
      ? t('purchase.summaryLoan', {
          amount: formatAmount(how.loanAmount, 'negativeOnly'),
          lender: loan.lender.trim() ? `${loan.lender.trim()} ` : '',
          months: loan.preview?.count ?? '',
        })
      : null,
  ].filter(Boolean);
  const feeParts = form.fees.rows
    .filter((f) => f.amount)
    .map((f) =>
      f.toLoan
        ? t('purchase.summaryFeeLoan', {
            name: f.row.name.trim(),
            amount: formatAmount(f.amount!, 'negativeOnly'),
          })
        : t('purchase.summaryFee', {
            name: f.row.name.trim(),
            amount: formatAmount(f.amount!, 'negativeOnly'),
            account: f.account?.name ?? '',
          }),
    );
  const sentence = [
    `${t('purchase.summary', { name: what.name.trim(), price: money(price), date })}: ${parts.join(` ${t('purchase.and')} `)}.`,
    ...feeParts.map((part) => `${part}.`),
  ].join(' ');
  const feeTotal = form.fees.total;
  const fromOut =
    (how.pay !== 'loan_only' ? (how.down?.amountMinor ?? 0) : 0) +
    form.fees.rows
      .filter((f) => !f.toLoan && f.account?.id === how.from?.account.id)
      .reduce((sum, f) => sum + (f.amount?.amountMinor ?? 0), 0);
  const effect =
    feeTotal.amountMinor > 0
      ? t('purchase.changeFees', { amount: formatAmount(feeTotal, 'negativeOnly') })
      : t('purchase.noChange');

  const row = (
    icon: string,
    color: string,
    title: string,
    subtitle: string | null,
    amount: Money,
    testID: string,
  ) => (
    <View style={styles.changeRow} accessible testID={testID}>
      <CategoryIcon icon={icon} color={color} />
      <View style={styles.flex}>
        <Text style={[typography.body, { color: colors.textPrimary }]}>{title}</Text>
        {subtitle && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>{subtitle}</Text>
        )}
      </View>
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
    <>
      <View style={[styles.sentence, { backgroundColor: colors.accentSoft }]}>
        <Text style={[typography.body, { color: colors.textPrimary }]} testID="purchase-summary">
          {sentence}
        </Text>
      </View>
      <View
        style={[styles.reviewCard, { borderColor: colors.border, backgroundColor: colors.surface }]}
      >
        <View style={styles.cardHead}>
          <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
            {t('purchase.whatChanges')}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => form.edit('how')} hitSlop={8}>
            <Text style={[typography.body, { color: colors.accent }]}>{t('purchase.edit')}</Text>
          </Pressable>
        </View>
        {row(
          ASSET_KIND_ICON[what.kind],
          'gray',
          what.name.trim(),
          t('purchase.newAsset', { kind: t(`assets.kind_${what.kind}`) }),
          price,
          'purchase-change-asset',
        )}
        {how.from &&
          fromOut > 0 &&
          row(
            how.from.account.icon,
            how.from.account.color,
            how.from.account.name,
            how.balanceAfter
              ? t('purchase.balanceAfter', {
                  amount: formatAmount(how.balanceAfter, 'negativeOnly'),
                })
              : null,
            { ...price, amountMinor: -fromOut },
            'purchase-change-from',
          )}
        {how.pay !== 'full' &&
          how.loanAmount &&
          row(
            'hand-coins',
            'pink',
            loan.name,
            loan.lender.trim()
              ? t('purchase.newLoan', { lender: loan.lender.trim() })
              : t('purchase.newLoanPlain'),
            { ...how.loanAmount, amountMinor: -(loan.principal ?? how.loanAmount).amountMinor },
            'purchase-change-loan',
          )}
        {feeTotal.amountMinor > 0 &&
          row(
            'receipt-text',
            'gray',
            t('purchase.feesRow'),
            t('purchase.feesSubtitle', {
              names: form.fees.rows.map((f) => f.row.name.trim()).join(', '),
            }),
            { ...feeTotal, amountMinor: -feeTotal.amountMinor },
            'purchase-change-fees',
          )}
        <View style={[styles.footer, { backgroundColor: colors.fieldBg }]} testID="purchase-effect">
          {[t('purchase.netWorthLabel'), t('purchase.netBalanceLabel')].map((label) => (
            <View
              key={label}
              style={styles.effectRow}
              accessible
              accessibilityLabel={`${label}: ${effect}`}
            >
              <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
                {label}
              </Text>
              <Text
                style={[
                  typography.subhead,
                  { color: feeTotal.amountMinor > 0 ? colors.expense : colors.textSecondary },
                ]}
              >
                {effect}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {how.pay !== 'full' && loan.preview && (
        <View
          style={[
            styles.reviewCard,
            { borderColor: colors.border, backgroundColor: colors.surface },
          ]}
        >
          <View style={styles.cardHead}>
            <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
              {t('purchase.stepLoan')}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => form.edit('loan')} hitSlop={8}>
              <Text style={[typography.body, { color: colors.accent }]}>{t('purchase.edit')}</Text>
            </Pressable>
          </View>
          <Text
            style={[typography.body, styles.pad, { color: colors.textPrimary }]}
            testID="purchase-review-loan"
          >
            {[
              t('purchase.loanCard', {
                count: loan.preview.count,
                amount: money(loan.preview.payment),
                date: formatDay(loan.firstPaymentOn, language),
              }),
              loan.payFromAccount
                ? t('purchase.loanFrom', { account: loan.payFromAccount.name })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text
            style={[
              typography.subhead,
              styles.pad,
              { color: loan.payFromAccount ? colors.accent : colors.textSecondary },
            ]}
          >
            {[
              t(loan.payFromAccount ? 'purchase.scheduled' : 'purchase.notScheduled'),
              loan.preview.due.length > 0
                ? t(loan.paidOutside ? 'purchase.duePaidNote' : 'purchase.dueToConfirmNote', {
                    count: loan.preview.due.length,
                  })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tile: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderRadius: radius.field,
  },
  card: {
    borderRadius: radius.field,
  },
  payCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  covered: {
    gap: spacing.xs,
  },
  coveredHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  pair: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  readRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  suffixed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    borderRadius: radius.field,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minWidth: 44,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.field,
  },
  preview: {
    gap: spacing.sm,
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
  sentence: {
    padding: spacing.gutter,
    borderRadius: radius.field,
  },
  reviewCard: {
    borderWidth: 1,
    borderRadius: radius.field,
    overflow: 'hidden',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  footer: {
    gap: 2,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  effectRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  due: {
    gap: spacing.sm,
  },
  feeCard: {
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  feeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  addFee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  pad: {
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.xs,
  },
});
