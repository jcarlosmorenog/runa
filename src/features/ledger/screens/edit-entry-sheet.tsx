import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { seriesProgress } from '@/domain/schedules';
import { type LocalDate, dateParts, localDate } from '@/domain/time';
import { formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { repeatBadge, repeatSummary } from '@/shared/repeat-copy';
import {
  Button,
  CategoryIcon,
  DateTimeField,
  DetailRow,
  FeeField,
  FieldError,
  HeaderButton,
  HeroAmountInput,
  Icon,
  KeyboardDoneBar,
  ListDivider,
  SegmentedControl,
  Surface,
  TextField,
  TypePill,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { type EditMode, useEditForm } from '../hooks/use-edit-form';
import type { EntryKind } from '../state/draft';
import { useEditStore } from '../state/edit-store';

const DESCRIPTION_MAX = 200;
const DIVIDER_INSET = spacing.gutter + 30 + spacing.xl;
const pick = (pathname: string, params: Record<string, string> = {}) =>
  router.push({ pathname, params: { ...params, draft: 'edit' } } as never);

/**
 * Flow 2 D + Flow 3 E: edit any expense, income or move. Opened by tapping a day-list row.
 * `?mode=confirm`: Edit & confirm (Flow 4 C). `?mode=series`: Edit series (Flow 4 F).
 */
export function EditEntrySheet() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const { id, mode = 'edit' } = useLocalSearchParams<{ id: string; mode?: EditMode }>();
  const form = useEditForm(id, mode);
  const { draft, account, to, entry, stored, errors } = form;

  // Each opening starts from the saved entry, not a discarded draft.
  useEffect(() => () => useEditStore.setState({ entryId: null }), []);

  // Drawn by the sheet, not the native header: iOS 26's glass header items don't pass taps to
  // custom React buttons, and the mock's header is a plain bar anyway.
  const header = (
    <>
      {/* Unsaved edits can't be swiped away: Cancel asks first (Flow 2 D). */}
      <Stack.Screen options={{ gestureEnabled: !form.dirty }} />
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <HeaderButton label={t('edit.cancel')} onPress={form.cancel} testID="edit-cancel" />
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t(
            mode === 'confirm'
              ? 'edit.confirmTitle'
              : mode === 'series'
                ? 'edit.seriesTitle'
                : 'edit.title',
          )}
        </Text>
        {mode === 'confirm' ? (
          // Confirm is the button at the bottom (Flow 4 C).
          <View style={styles.headerSpacer} />
        ) : (
          <HeaderButton
            label={t('edit.save')}
            bold
            disabled={!form.dirty}
            onPress={() => void form.save()}
            testID="edit-save"
          />
        )}
      </View>
    </>
  );
  if (!form.loaded || !entry || !stored || !account || !draft.day) return header;

  const isMove = draft.kind === 'transfer';
  const tone = isMove ? 'move' : draft.kind === 'income' ? 'income' : 'expense';
  const kinds: { value: EntryKind; label: string }[] = [
    { value: 'expense', label: t('quickAdd.expense') },
    { value: 'income', label: t('quickAdd.income') },
    { value: 'transfer', label: t('quickAdd.transfer') },
  ];
  const at = toDate(draft.day, draft.time.hours, draft.time.minutes);
  const repeat = draft.repeat ?? form.seriesRepeat;
  const seriesLeft = form.series
    ? seriesProgress(form.series.schedule, form.series.entries, null).left
    : undefined;
  const label = draft.label;

  return (
    <>
      {header}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.screenBg }}
        contentContainerStyle={styles.content}
        testID="edit-sheet"
      >
        {mode === 'series' && (
          <Text style={[typography.subhead, { color: colors.textSecondary }]}>
            {t('edit.seriesHint')}
          </Text>
        )}
        <Surface style={styles.amountCard}>
          <TypePill
            label={
              form.shape === 'exchange'
                ? t('edit.exchange')
                : t(
                    isMove
                      ? 'quickAdd.transfer'
                      : draft.kind === 'income'
                        ? 'quickAdd.income'
                        : 'quickAdd.expense',
                  )
            }
            tone={tone}
          />
          {form.shape === 'exchange' && to ? (
            <View style={styles.exchange}>
              <View style={styles.side}>
                <Text style={[typography.label, { color: colors.textSecondary }]}>
                  {t('edit.sent')}
                </Text>
                <HeroAmountInput
                  size="medium"
                  value={draft.amountText}
                  onChangeText={draft.setAmountText}
                  currency={account.currency}
                  tone="move"
                  accessibilityLabel={t('edit.sent')}
                  testID="edit-sent"
                />
              </View>
              <Icon name="arrow-left-right" size={18} color={colors.textTertiary} />
              <View style={styles.side}>
                <Text style={[typography.label, { color: colors.textSecondary }]}>
                  {t('edit.received')}
                </Text>
                <HeroAmountInput
                  size="medium"
                  value={draft.receivedText}
                  onChangeText={draft.setReceivedText}
                  currency={to.currency}
                  tone="move"
                  accessibilityLabel={t('edit.received')}
                  testID="edit-received"
                />
              </View>
            </View>
          ) : (
            <>
              <HeroAmountInput
                value={draft.amountText}
                onChangeText={draft.setAmountText}
                currency={account.currency}
                tone={tone}
                accessibilityLabel={t('quickAdd.amount')}
                testID="edit-amount"
              />
              <View style={styles.hint}>
                <Icon name="pencil" size={13} color={colors.textTertiary} />
                <Text style={[typography.subhead, { color: colors.textTertiary }]}>
                  {t('edit.tapToEdit')}
                </Text>
              </View>
            </>
          )}
          {errors.amount && <FieldError text={t('edit.amountError')} testID="amount-error" />}
          {form.inBase && (
            <View
              accessible
              accessibilityLabel={`${form.inBase.spoken} ${form.inBase.detail}`}
              style={[styles.fx, { backgroundColor: colors.fieldBg }]}
            >
              <Icon name="circle-dollar-sign" size={13} color={colors.textSecondary} />
              <Text style={[styles.fxAmount, { color: colors.textPrimary }]}>
                {form.inBase.text}
              </Text>
              <Text style={[styles.fxDetail, { color: colors.textSecondary }]}>
                {form.inBase.detail}
              </Text>
            </View>
          )}
          {form.leaves && (
            <View style={[styles.fx, { backgroundColor: colors.fieldBg }]}>
              <Icon name="info" size={13} color={colors.textSecondary} />
              <Text style={[styles.fxDetail, { color: colors.textSecondary }]}>
                {t('edit.leaves', { account: account.name })}
              </Text>
              <Text style={[styles.fxAmount, { color: colors.textPrimary }]}>{form.leaves}</Text>
            </View>
          )}
        </Surface>

        <View style={styles.section}>
          <Text style={[typography.label, { color: colors.textSecondary }]}>{t('edit.type')}</Text>
          <SegmentedControl
            options={kinds}
            value={draft.kind}
            onChange={draft.setKind}
            testID="edit-kind"
          />
        </View>

        <Surface padded={false} style={styles.details}>
          {isMove ? (
            <>
              <DetailRow
                icon="landmark"
                label={t('quickAdd.from')}
                value={`${account.name} · ${account.currency}`}
                onPress={() => pick('/pick-account', { side: 'from' })}
                testID="edit-from"
              />
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="landmark"
                label={t('quickAdd.to')}
                value={to ? `${to.name} · ${to.currency}` : t('quickAdd.choose')}
                onPress={() => pick('/pick-account', { side: 'to' })}
                error={errors.to ? t('edit.toError') : undefined}
                testID="edit-to"
              />
              {form.rate && (
                <>
                  <ListDivider inset={DIVIDER_INSET} />
                  <DetailRow
                    icon="circle-dollar-sign"
                    label={t('edit.rate')}
                    value={form.rate.value}
                  >
                    {form.rate.banxico && (
                      <Text style={[styles.fxDetail, { color: colors.textTertiary }]}>
                        {t('edit.banxicoRate', { rate: form.rate.banxico })}
                      </Text>
                    )}
                  </DetailRow>
                </>
              )}
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="tag"
                label={t('quickAdd.label')}
                value={label?.name ?? t('quickAdd.auto')}
                leading={
                  label && <CategoryIcon icon={label.icon} color={label.color} size="micro" />
                }
                onPress={() => pick('/pick-label')}
                testID="edit-label"
              />
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="receipt-text"
                label={t('edit.fee')}
                value={draft.feeOpen ? undefined : t('edit.none')}
                onPress={draft.feeOpen ? undefined : () => draft.setFeeOpen(true)}
                testID="edit-fee"
              />
              {draft.feeOpen && (
                <View style={styles.feeField}>
                  <FeeField
                    label={t('edit.fee')}
                    value={draft.feeText}
                    onChangeText={draft.setFeeText}
                    currency={account.currency}
                    removeLabel={t('quickAdd.removeFee')}
                    onRemove={() => draft.setFeeOpen(false)}
                  />
                  {errors.fee && <FieldError text={t('edit.feeError')} />}
                </View>
              )}
            </>
          ) : (
            <>
              <DetailRow
                icon="landmark"
                label={t('edit.account')}
                value={`${account.name} · ${account.currency}`}
                onPress={() => pick('/pick-account', { side: 'from' })}
                testID="edit-account"
              />
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="tag"
                label={t('edit.category')}
                value={draft.category?.name ?? t('quickAdd.choose')}
                leading={
                  draft.category && (
                    <CategoryIcon
                      icon={draft.category.icon}
                      color={draft.category.color}
                      size="micro"
                    />
                  )
                }
                onPress={() => pick('/pick-category')}
                error={errors.category ? t('edit.categoryError') : undefined}
                testID="edit-category"
              />
              {form.installments && mode !== 'series' && (
                <>
                  <ListDivider inset={DIVIDER_INSET} />
                  <DetailRow
                    icon="calendar-range"
                    label={t('edit.installments')}
                    value={
                      form.installments.months
                        ? t('edit.installmentsValue', {
                            months: form.installments.months,
                            billed: form.installments.billed,
                          })
                        : t('edit.paidAtOnce')
                    }
                    onPress={form.installments.locked ? undefined : form.chooseInstallments}
                    testID="edit-installments"
                  >
                    {form.installments.locked && (
                      <Text style={[styles.fxDetail, { color: colors.textTertiary }]}>
                        {t('edit.installmentsLocked')}
                      </Text>
                    )}
                  </DetailRow>
                </>
              )}
            </>
          )}
          {mode === 'series' && repeat ? (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="repeat"
                label={t('edit.repeat')}
                value={repeatSummary(t, language, repeat.recurrence, repeat.end, entry.occurredOn)}
                onPress={() => pick('/repeat', { start: entry.occurredOn })}
                testID="edit-repeat"
              />
            </>
          ) : (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow icon="calendar-x" label={t('edit.date')}>
                <DateTimeField
                  mode="date"
                  value={at}
                  label={t('edit.date')}
                  onChange={(value) => useEditStore.getState().setDay(localDateOf(value))}
                  testID="edit-date"
                />
              </DetailRow>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow icon="clock" label={t('edit.time')}>
                <DateTimeField
                  mode="time"
                  value={at}
                  label={t('edit.time')}
                  onChange={(value) =>
                    useEditStore
                      .getState()
                      .setTime({ hours: value.getHours(), minutes: value.getMinutes() })
                  }
                  testID="edit-time"
                />
              </DetailRow>
            </>
          )}
          {mode === 'edit' && (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="circle-check"
                label={t('edit.status')}
                value={t(`edit.${draft.status === 'void' ? 'cleared' : draft.status}`)}
                leading={
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          draft.status === 'cleared' ? colors.income : colors.warning,
                      },
                    ]}
                  />
                }
                onPress={draft.status === 'scheduled' ? undefined : form.chooseStatus}
                testID="edit-status"
              />
            </>
          )}
          {mode === 'edit' && form.series && seriesLeft !== undefined && (
            <>
              <ListDivider inset={DIVIDER_INSET} />
              <DetailRow
                icon="repeat"
                label={t('edit.series')}
                value={[
                  repeatBadge(t, form.series.schedule.recurrence),
                  seriesLeft === null
                    ? t('recurring.noEnd')
                    : t('recurring.left', { count: seriesLeft }),
                ].join(' · ')}
                // Replaces this sheet rather than stacking a second modal on it.
                onPress={() =>
                  router.replace({
                    pathname: '/series/[id]',
                    params: { id: form.series!.schedule.id },
                  })
                }
                testID="edit-series"
              />
            </>
          )}
        </Surface>

        <View style={styles.section}>
          <Text style={[typography.label, { color: colors.textSecondary }]}>
            {t('edit.description')}
          </Text>
          <TextField
            value={draft.description}
            onChangeText={draft.setDescription}
            placeholder={t('edit.descriptionPlaceholder')}
            maxLength={DESCRIPTION_MAX}
            multiline
            background="surface"
            testID="edit-description"
          />
        </View>

        {mode === 'confirm' && (
          <>
            {form.series && (
              <Surface padded={false}>
                <View style={styles.toggle}>
                  <View style={styles.flex}>
                    <Text style={[typography.body, { color: colors.textPrimary }]}>
                      {t('edit.alsoFuture')}
                    </Text>
                    <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                      {t('edit.alsoFutureHint')}
                    </Text>
                  </View>
                  <Switch
                    value={draft.alsoFuture}
                    onValueChange={draft.setAlsoFuture}
                    trackColor={{ true: colors.accent }}
                    accessibilityLabel={t('edit.alsoFuture')}
                    testID="edit-also-future"
                  />
                </View>
              </Surface>
            )}
            <Button
              label={form.confirmLabel}
              icon="check"
              onPress={() => void form.save()}
              testID="edit-confirm"
            />
          </>
        )}

        {mode === 'edit' && (
          <>
            <Button
              label={t('edit.delete')}
              icon="trash"
              variant="danger"
              onPress={form.remove}
              testID="edit-delete"
            />

            <Text style={[styles.footer, { color: colors.textTertiary }]}>
              {t('edit.footer', {
                seq: stored.transaction.seq,
                date: formatDayMonth(localDateOf(new Date(stored.updatedAt)), language),
              })}
              {' · '}
              {t('edit.notSynced')}
            </Text>
          </>
        )}
      </ScrollView>
      {/* The root Done bar sits behind this modal, so the sheet carries its own. */}
      <KeyboardDoneBar label={t('pickers.done')} />
    </>
  );
}

/** A native picker's Date (phone time zone) as the day it shows. */
function localDateOf(value: Date): LocalDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return localDate(`${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`);
}

function toDate(day: LocalDate, hours: number, minutes: number): Date {
  const { year, month, day: date } = dateParts(day);
  return new Date(year, month - 1, date, hours, minutes);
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
  headerSpacer: {
    width: 56,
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
  content: {
    gap: spacing.xl,
    padding: spacing.gutter,
    paddingBottom: spacing.gutter * 3,
  },
  amountCard: {
    alignItems: 'stretch',
    paddingVertical: spacing.gutter,
    paddingHorizontal: 20,
    gap: spacing.md,
  },
  exchange: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  side: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  fx: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    flexWrap: 'wrap',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.tileSmall,
  },
  fxAmount: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  fxDetail: {
    fontSize: 12,
    fontWeight: '500',
  },
  section: {
    gap: 7,
  },
  details: {
    paddingBottom: 0,
  },
  feeField: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  footer: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
});
