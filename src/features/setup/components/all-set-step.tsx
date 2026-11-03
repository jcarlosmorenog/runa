import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDeviceAuthKind, useServices } from '@/di';
import { SEED_CATEGORIES } from '@/domain/categories';
import { formatAmount } from '@/shared/format';
import { useQuickAddRequest } from '@/shared/quick-add-request';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  AmountText,
  BrandMark,
  Button,
  Icon,
  type IconName,
  LinkButton,
  ListDivider,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useNetWorth } from '../hooks/use-net-worth';
import { useSetup } from '../hooks/use-setup';
import { useSetupStore } from '../state/setup-store';

/** Flow 1 "All set": the summary, then the Ledger. No step indicator and no back. */
export function AllSetStep() {
  const { colors } = useTheme();
  const { t } = useT();
  const insets = useSafeAreaInsets();
  const services = useServices();
  const { progress } = useSetup();
  const { total, unconverted } = useNetWorth(progress?.accounts ?? []);
  const kind = useDeviceAuthKind();
  const appLock = useObservable(services.settings.setting('appLock'));
  if (!progress) return null;

  const skip = new Set(progress.skip);
  const builtIns = SEED_CATEGORIES.filter((s) => s.builtIn).length;
  const chosen = SEED_CATEGORIES.filter(
    (s) => !s.builtIn && !skip.has(s.key) && !(s.parentKey && skip.has(s.parentKey)),
  ).length;
  const method = kind === 'face_id' || kind === 'touch_id' ? kind : 'passcode';
  const rows: { icon: IconName; label: string; value: string }[] = [
    {
      icon: method === 'touch_id' ? 'fingerprint-pattern' : 'scan-face',
      label: t(`security.method_${method}`),
      value: t(appLock?.enabled ? 'setup.done.on' : 'setup.done.off'),
    },
    {
      icon: 'circle-dollar-sign',
      label: t('setup.done.baseCurrency'),
      value: progress.baseCurrency,
    },
    { icon: 'shapes', label: t('setup.done.categories'), value: `${chosen} + ${builtIns}` },
    { icon: 'wallet', label: t('setup.done.accounts'), value: String(progress.accounts.length) },
  ];

  async function leave(firstExpense: boolean) {
    if (firstExpense) useQuickAddRequest.getState().ask({ kind: 'expense' });
    await services.leaveSetup();
    useSetupStore.setState({ progress: null });
  }

  return (
    <View
      style={[styles.screen, { paddingBottom: insets.bottom + spacing.md }]}
      testID="setup-done"
    >
      <View style={styles.body}>
        <View>
          <BrandMark size={88} />
          <View
            style={[styles.badge, { backgroundColor: colors.income, borderColor: colors.surface }]}
          >
            <Icon name="check" size={16} color={colors.onColor} />
          </View>
        </View>
        <View style={styles.heading}>
          <Text
            accessibilityRole="header"
            style={[typography.largeTitle, { color: colors.textPrimary }]}
          >
            {t('setup.done.title')}
          </Text>
          <Text style={[typography.lead, { color: colors.textSecondary }]}>
            {t('setup.done.accounts', { count: progress.accounts.length })} ·{' '}
            {t('setup.done.netWorth')}
          </Text>
          <AmountText
            value={total}
            size="hero"
            colored={false}
            sign="negativeOnly"
            code="after"
            testID="all-set-net-worth"
          />
          {unconverted.map((amount) => (
            <Text
              key={amount.currency}
              style={[typography.subhead, { color: colors.textSecondary }]}
            >
              {t('setup.accounts.notConverted', {
                amount: `${amount.currency} ${formatAmount(amount, 'negativeOnly')}`,
              })}
            </Text>
          ))}
        </View>
        <View style={[styles.summary, { backgroundColor: colors.fieldBg }]}>
          {rows.map((row, index) => (
            <Fragment key={row.label}>
              {index > 0 && <ListDivider inset={spacing.gutter + 40} />}
              <View accessible accessibilityLabel={`${row.label}, ${row.value}`} style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: colors.surface }]}>
                  <Icon name={row.icon} size={16} color={colors.accent} />
                </View>
                <Text style={[typography.body, styles.flex, { color: colors.textPrimary }]}>
                  {row.label}
                </Text>
                <Text style={[typography.field, { color: colors.textSecondary }]}>{row.value}</Text>
                <Icon name="check" size={16} color={colors.income} />
              </View>
            </Fragment>
          ))}
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('setup.done.firstExpense')}
          icon="plus"
          onPress={() => void leave(true)}
          testID="setup-first-expense"
        />
        <View style={styles.center}>
          <LinkButton
            icon="arrow-right"
            label={t('setup.done.goToLedger')}
            onPress={() => void leave(false)}
            testID="setup-go-to-ledger"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutter + 8,
  },
  body: {
    gap: spacing.xl * 2,
    paddingTop: 64,
  },
  heading: {
    gap: spacing.sm,
  },
  badge: {
    position: 'absolute',
    left: 74,
    top: -8,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    borderRadius: radius.list,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    minHeight: 52,
    paddingHorizontal: spacing.gutter,
  },
  rowIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.tileSmall,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  actions: {
    gap: spacing.md,
  },
  center: {
    alignItems: 'center',
  },
});
