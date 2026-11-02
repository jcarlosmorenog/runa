import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useServices } from '@/di';
import { formatAmount, formatDay } from '@/shared/format';
import { DUE_TONE, duePill } from '@/shared/due-copy';
import { useT } from '@/shared/i18n';
import { repeatBadge } from '@/shared/repeat-copy';
import { useObservable } from '@/shared/use-observable';
import {
  AmountInput,
  AmountText,
  Badge,
  Button,
  DetailRow,
  HeaderButton,
  HeroAmountInput,
  KeyboardDoneBar,
  ListDivider,
  Notice,
  Surface,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { CardPaymentChips } from '../components/card-payment-chips';
import { rowParts } from '../components/entry-row';
import { useConfirmForm } from '../hooks/use-confirm-form';

const DIVIDER_INSET = spacing.gutter + 30 + spacing.xl;

/**
 * Flow 4 B: confirm a scheduled entry. Shows when it's due, what it is, where it moves money and
 * the series it belongs to; Confirm posts it, Skip once drops this one, Edit opens the Edit sheet.
 */
export function ConfirmSheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const form = useConfirmForm(id);
  const services = useServices();
  const { entry } = form;
  const card = useObservable(
    services.ledger.cardStatus(entry?.toAccount?.id ?? '', services.calendar.today()),
  );

  const header = (
    <View style={[styles.header, { backgroundColor: colors.surface }]}>
      <HeaderButton
        label={t('edit.cancel')}
        onPress={() => router.back()}
        testID="confirm-cancel"
      />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
        {t('confirm.title')}
      </Text>
      <View style={styles.spacer} />
    </View>
  );
  if (!form.entry) return header;

  const row = rowParts(form.entry, t);
  const pill = duePill(t, language, form.entry.occurredOn, form.today);
  const isMove = form.entry.toAccount !== null;
  const tone = isMove ? 'move' : form.entry.kind === 'income' ? 'income' : 'expense';
  const series = form.progress && form.entry.repeat ? form.entry.repeat : null;
  const canEnd = !!series && !form.isLoan && form.progress?.left !== 0;
  const fee = form.entry.fee;

  return (
    <>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        testID="confirm-sheet"
      >
        <Surface style={styles.hero}>
          <View style={styles.pill} testID="confirm-due">
            <Badge
              label={pill.label}
              tone={DUE_TONE[pill.state]}
              icon={pill.state === 'overdue' ? 'circle-alert' : 'clock'}
            />
          </View>
          {row.leading}
          {form.input === 'received' && form.entry.sent ? (
            <View style={styles.exchange}>
              <View style={styles.side}>
                <Text style={[typography.label, { color: colors.textSecondary }]}>
                  {t('confirm.youSend')}
                </Text>
                <AmountText value={form.entry.sent} size="tile" colored={false} code="after" />
              </View>
              <View style={styles.side}>
                <Text style={[typography.label, { color: colors.textSecondary }]}>
                  {t('confirm.youReceive')}
                </Text>
                <HeroAmountInput
                  size="medium"
                  value={form.text}
                  onChangeText={form.setText}
                  currency={form.currency}
                  tone="move"
                  placeholder={form.placeholder}
                  autoFocus
                  accessibilityLabel={t('confirm.youReceive')}
                  testID="confirm-received"
                />
              </View>
            </View>
          ) : form.input === 'amount' ? (
            <HeroAmountInput
              value={form.text}
              onChangeText={form.setText}
              currency={form.currency}
              tone={tone}
              placeholder={form.placeholder}
              autoFocus={form.entry.amountVaries}
              accessibilityLabel={t('quickAdd.amount')}
              testID="confirm-amount"
            />
          ) : (
            <AmountText
              value={form.splitTotal ?? form.entry.amount}
              size="hero"
              colored={!isMove}
              sign={isMove ? 'negativeOnly' : 'exceptZero'}
              code="after"
              testID="confirm-amount"
            />
          )}
          <View style={styles.what}>
            <Text style={[typography.headline, { color: colors.textPrimary }]}>{row.title}</Text>
            <Text style={[typography.subhead, { color: colors.textSecondary }]}>{row.route}</Text>
          </View>
          {form.lastTime && (
            <Text style={[typography.subhead, { color: colors.textTertiary }]}>
              {form.lastTime}
            </Text>
          )}
          {form.loanLine && (
            <Text
              style={[typography.subhead, { color: colors.textSecondary }]}
              testID="confirm-loan-line"
            >
              {form.loanLine}
            </Text>
          )}
        </Surface>

        {form.isLoan && (
          // S10: editable to match the bank statement; the total follows.
          <Surface padded={false}>
            {(['principal', 'interest', 'vat'] as const).map((part, index) => (
              <View key={part}>
                {index > 0 && <ListDivider inset={spacing.gutter} />}
                <View style={styles.splitRow}>
                  <Text style={[typography.body, styles.flex, { color: colors.textSecondary }]}>
                    {t(part === 'vat' ? 'loans.vatLine' : `loans.${part}`)}
                  </Text>
                  <View style={styles.splitInput}>
                    <AmountInput
                      value={form.splitText(part)}
                      onChangeText={(text) => form.setSplitText(part, text)}
                      currency={form.currency}
                      accessibilityLabel={t(part === 'vat' ? 'loans.vatLine' : `loans.${part}`)}
                      compact
                      testID={`confirm-${part}`}
                    />
                  </View>
                </View>
              </View>
            ))}
          </Surface>
        )}

        {form.kind === 'card_payment' && form.entry.toAccount && (
          <>
            <CardPaymentChips
              cardId={form.entry.toAccount.id}
              cardName={form.entry.toAccount.name}
              amountText={form.text}
              setAmountText={form.setText}
              scheduled={form.scheduledAmount}
            />
            {card?.badge === 'paid' && (
              <Notice tone="warning" text={t('confirm.statementPaid')} testID="confirm-paid" />
            )}
          </>
        )}

        <Surface padded={false}>
          {isMove ? (
            <>
              <DetailRow
                icon="landmark"
                label={t('confirm.from')}
                value={form.entry.account.name}
              />
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="landmark"
                label={t('confirm.to')}
                value={form.entry.toAccount?.name}
              />
              {fee && (
                <>
                  <ListDivider inset={DIVIDER_INSET} />
                  <DetailRow
                    icon="receipt-text"
                    label={t('confirm.fee')}
                    value={`${formatAmount(fee, 'negativeOnly')} ${fee.currency}`}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <DetailRow
                icon="landmark"
                label={t(form.entry.kind === 'income' ? 'confirm.receivedIn' : 'confirm.paidFrom')}
                value={form.entry.account.name}
              />
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="tag"
                label={t('confirm.category')}
                value={form.entry.category?.name ?? t('ledger.uncategorized')}
              />
            </>
          )}
          <ListDivider inset={DIVIDER_INSET} />
          <DetailRow
            icon="calendar-range"
            label={t('confirm.date')}
            value={formatDay(form.savedOn, language)}
            testID="confirm-date"
          />
          {series && (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="repeat"
                label={t('confirm.repeats')}
                value={repeatBadge(t, series)}
              />
            </>
          )}
          {series && form.keepRepeating && form.progress?.next && (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="calendar-range"
                label={t('confirm.next')}
                value={formatDay(form.progress.next, language)}
                testID="confirm-next"
              />
            </>
          )}
        </Surface>

        {canEnd && series && (
          <View style={styles.section}>
            <Surface padded={false}>
              <View style={styles.toggle}>
                <View style={styles.flex}>
                  <Text style={[typography.body, { color: colors.textPrimary }]}>
                    {t('confirm.keepRepeating', {
                      cadence: repeatBadge(t, series).toLowerCase(),
                    })}
                  </Text>
                  <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                    {form.progress?.left == null || form.progress.total == null
                      ? t('confirm.noEnd')
                      : t('confirm.left', {
                          left: form.progress.left,
                          total: form.progress.total,
                        })}
                  </Text>
                </View>
                <Switch
                  value={form.keepRepeating}
                  onValueChange={form.setKeepRepeating}
                  trackColor={{ true: colors.accent }}
                  accessibilityLabel={t('confirm.keepRepeating', {
                    cadence: repeatBadge(t, series).toLowerCase(),
                  })}
                  testID="confirm-keep-repeating"
                />
              </View>
            </Surface>
            {!form.keepRepeating && (
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('confirm.endsAfterThis')}
              </Text>
            )}
          </View>
        )}

        <Notice text={t('confirm.info')} />

        <View style={styles.actions}>
          <Button
            label={t(`confirm.button.${form.kind}`)}
            icon="check"
            disabled={!form.valid}
            onPress={() => void form.confirm()}
            testID="confirm-button"
          />
          <View style={styles.secondary}>
            <View style={styles.flex}>
              <Button
                label={t('confirm.skipOnce')}
                variant="secondary"
                onPress={() => void form.skip()}
                testID="confirm-skip"
              />
            </View>
            <View style={styles.flex}>
              <Button
                label={t('confirm.edit')}
                variant="secondary"
                onPress={form.edit}
                testID="confirm-edit"
              />
            </View>
          </View>
        </View>
      </ScrollView>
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
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 3,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.gutter,
    paddingHorizontal: 20,
  },
  pill: {
    alignSelf: 'center',
  },
  exchange: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.xl,
  },
  side: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  what: {
    alignItems: 'center',
    gap: 2,
  },
  section: {
    gap: spacing.sm,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
  },
  flex: {
    flex: 1,
  },
  actions: {
    gap: spacing.md,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.gutter,
  },
  splitInput: {
    width: 170,
  },
  secondary: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
