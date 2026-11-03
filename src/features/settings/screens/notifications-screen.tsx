import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type Money, money } from '@/domain/money';
import { DEFAULT_REMINDERS, type ReminderSettings } from '@/domain/reminders';
import { formatAmount } from '@/shared/format';
import { useAmountsMasked } from '@/shared/hide-amounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  BrandMark,
  Button,
  CategoryIcon,
  DateTimeField,
  Icon,
  type IconName,
  ListDivider,
  MIN_TOUCH_TARGET,
  SectionLabel,
  SegmentedControl,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useNotificationPermission } from '../hooks/use-notification-permission';

const DAYS = ['1', '3', '5'] as const;

/** Flow 9 F · Notifications: due-day and card reminders, scheduled on this iPhone. */
export function NotificationsScreen() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const masked = useAmountsMasked();
  const { status, request } = useNotificationPermission();
  const settings = useObservable(services.settings.setting('reminders')) ?? DEFAULT_REMINDERS;
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const card = balances.find((b) => b.account.type === 'credit_card');
  const today = services.calendar.today();
  const cardStatus = useObservable(services.ledger.cardStatus(card?.account.id ?? '', today));
  const blocked = status === 'denied';

  const save = (change: Partial<ReminderSettings>) =>
    void services.saveReminderSettings({ ...settings, ...change });

  // The example uses the first card's open statement, else the design's sample.
  const example: { name: string; amount: Money } =
    card && cardStatus && cardStatus.toPay.amountMinor > 0
      ? { name: card.account.name, amount: cardStatus.toPay }
      : { name: t('notifications.exampleCard'), amount: money(932000, BASE_CURRENCY) };
  const exampleText = masked
    ? t('notifications.cardHidden', { name: example.name, count: settings.card.daysBefore })
    : t('notifications.card', {
        name: example.name,
        amount: `${example.amount.currency} ${formatAmount(example.amount, 'negativeOnly')}`,
        count: settings.card.daysBefore,
      });
  const time = new Date(2000, 0, 1, settings.dueDay.time.hours, settings.dueDay.time.minutes);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.screenBg }}
      contentContainerStyle={styles.content}
      testID="notifications"
    >
      {blocked && (
        <View
          style={[styles.notice, { backgroundColor: colors.warningSoft }]}
          testID="notifications-denied"
        >
          <View style={styles.noticeRow}>
            <Icon name="bell-off" size={18} color={colors.warningText} />
            <View style={styles.flex}>
              <Text style={[typography.body, { color: colors.warningText }]}>
                {t('notifications.offTitle')}
              </Text>
              <Text style={[typography.subhead, { color: colors.warningText }]}>
                {t('notifications.offBody')}
              </Text>
            </View>
          </View>
          <Button
            label={t('notifications.openSettings')}
            icon="external-link"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
            testID="notifications-open-settings"
          />
        </View>
      )}
      {status === 'undetermined' && (
        <View
          style={[styles.notice, { backgroundColor: colors.accentSoft }]}
          testID="notifications-ask"
        >
          <View style={styles.noticeRow}>
            <Icon name="bell" size={18} color={colors.accent} />
            <View style={styles.flex}>
              <Text style={[typography.body, { color: colors.textPrimary }]}>
                {t('notifications.askTitle')}
              </Text>
              <Text style={[typography.subhead, { color: colors.textSecondary }]}>
                {t('notifications.askBody')}
              </Text>
            </View>
          </View>
          <Button
            label={t('notifications.allow')}
            icon="bell"
            onPress={() => void request()}
            testID="notifications-allow"
          />
        </View>
      )}

      <View style={blocked && styles.disabled}>
        <SectionLabel>{t('notifications.dueSection')}</SectionLabel>
        <Surface padded={false}>
          <ToggleRow
            icon="calendar-clock"
            color="orange"
            label={t('notifications.dueToggle')}
            value={settings.dueDay.enabled}
            disabled={blocked}
            onChange={(enabled) => save({ dueDay: { ...settings.dueDay, enabled } })}
            testID="notifications-due"
          />
          <ListDivider inset={spacing.gutter + 40} />
          <View style={styles.row}>
            <Text
              style={[typography.body, styles.flex, styles.indent, { color: colors.textPrimary }]}
            >
              {t('notifications.time')}
            </Text>
            <DateTimeField
              mode="time"
              value={time}
              label={t('notifications.time')}
              onChange={(value) =>
                save({
                  dueDay: {
                    ...settings.dueDay,
                    time: { hours: value.getHours(), minutes: value.getMinutes() },
                  },
                })
              }
              testID="notifications-time"
            />
          </View>
        </Surface>
        <Caption text={t('notifications.dueCaption')} />

        <SectionLabel>{t('notifications.cardSection')}</SectionLabel>
        <Surface padded={false}>
          <ToggleRow
            icon="credit-card"
            color="blue"
            label={t('notifications.cardToggle')}
            value={settings.card.enabled}
            disabled={blocked}
            onChange={(enabled) => save({ card: { ...settings.card, enabled } })}
            testID="notifications-card"
          />
          <ListDivider inset={spacing.gutter + 40} />
          <View style={styles.row}>
            <Text
              style={[typography.body, styles.flex, styles.indent, { color: colors.textPrimary }]}
            >
              {t('notifications.daysBefore')}
            </Text>
            <View style={styles.days}>
              <SegmentedControl
                options={DAYS.map((d) => ({ value: d, label: d }))}
                value={String(settings.card.daysBefore) as (typeof DAYS)[number]}
                onChange={(d) =>
                  save({ card: { ...settings.card, daysBefore: Number(d) as 1 | 3 | 5 } })
                }
                testID="notifications-days"
              />
            </View>
          </View>
          <ListDivider inset={spacing.gutter + 40} />
          <ToggleRow
            label={t('notifications.onDueDay')}
            value={settings.card.onDueDay}
            disabled={blocked}
            onChange={(onDueDay) => save({ card: { ...settings.card, onDueDay } })}
            testID="notifications-due-day"
          />
          <View style={styles.example}>
            <SectionLabel>{t('notifications.example')}</SectionLabel>
            <View style={[styles.preview, { backgroundColor: colors.fieldBg }]}>
              <BrandMark size={22} />
              <Text
                style={[typography.field, styles.flex, { color: colors.textPrimary }]}
                testID="notifications-example"
              >
                {exampleText}
              </Text>
            </View>
          </View>
        </Surface>
        <Caption text={t('notifications.cardCaption')} />
      </View>

      <View style={styles.footer}>
        <Icon name="clock" size={14} color={colors.textSecondary} />
        <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
          {t('notifications.footer')}
        </Text>
      </View>
    </ScrollView>
  );
}

type ToggleRowProps = {
  icon?: IconName;
  color?: string;
  label: string;
  value: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
  testID: string;
};

function ToggleRow({ icon, color, label, value, disabled, onChange, testID }: ToggleRowProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {icon && color && <CategoryIcon icon={icon} color={color} size="small" />}
      <Text
        style={[
          typography.body,
          styles.flex,
          !icon && styles.indent,
          { color: colors.textPrimary },
        ]}
      >
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityState={{ disabled }}
        trackColor={{ true: colors.accent }}
        accessibilityLabel={label}
        testID={testID}
      />
    </View>
  );
}

function Caption({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[typography.subhead, styles.caption, { color: colors.textSecondary }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.gutter * 4,
  },
  notice: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.field,
    marginBottom: spacing.md,
  },
  noticeRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH_TARGET + 8,
    paddingHorizontal: spacing.gutter,
  },
  indent: {
    paddingLeft: 40,
  },
  days: {
    width: 132,
  },
  example: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.field,
  },
  caption: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  disabled: {
    opacity: 0.5,
  },
  flex: {
    flex: 1,
  },
});
