import { router } from 'expo-router';
import { Fragment } from 'react';
import { ActionSheetIOS, Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import {
  type SetupAccount,
  type SetupAccountKind,
  openingBalanceOf,
  setupAccountIcon,
} from '@/domain/setup';
import { formatAmount } from '@/shared/format';
import { type AppLanguage, useT } from '@/shared/i18n';
import {
  AmountText,
  Button,
  CategoryIcon,
  Icon,
  LinkButton,
  ListDivider,
  ListRow,
  RoundIconButton,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

import { useNetWorth } from '../hooks/use-net-worth';
import { useSetup } from '../hooks/use-setup';
import { StepLayout } from './step-layout';

const openSheet = (params: { kind: SetupAccountKind } | { id: string }) =>
  router.push({ pathname: '/setup/account', params });

/** Flow 1 step "Accounts": today's balances, the starting point (never income). */
export function AccountsStep() {
  const { colors } = useTheme();
  const { t, language } = useT();
  const toast = useToast();
  const services = useServices();
  const { progress, update } = useSetup();
  const { total, unconverted } = useNetWorth(progress?.accounts ?? []);
  if (!progress) return null;
  const { accounts } = progress;

  function addAnother() {
    const options = [t('setup.account.cashBank'), t('setup.account.card'), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, (index) => {
      if (index === 0) openSheet({ kind: 'cash_bank' });
      if (index === 1) openSheet({ kind: 'credit_card' });
    });
  }

  async function finish() {
    try {
      await services.finishSetup(progress!, language as AppLanguage);
      update({ step: 'done' });
    } catch {
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
    }
  }

  return (
    <StepLayout
      title={t('setup.accounts.title')}
      subtitle={t('setup.accounts.subtitle')}
      testID="setup-accounts"
      footer={
        <>
          <Button
            label={t('setup.accounts.finish')}
            icon="check"
            disabled={accounts.length === 0}
            onPress={() => void finish()}
            testID="setup-finish"
          />
          <Text style={[typography.subhead, styles.center, { color: colors.textSecondary }]}>
            {accounts.length === 0
              ? t('setup.accounts.finishHint')
              : t('setup.accounts.count', { count: accounts.length })}
          </Text>
        </>
      }
    >
      {accounts.length === 0 ? (
        <>
          <KindTile
            kind="cash_bank"
            title={t('setup.account.cashBank')}
            hint={t('setup.accounts.cashBankHint')}
          />
          <KindTile
            kind="credit_card"
            title={t('setup.account.card')}
            hint={t('setup.accounts.cardHint')}
          />
          <View style={styles.note}>
            <Icon name="info" size={14} color={colors.textTertiary} />
            <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
              {t('setup.accounts.later')}
            </Text>
          </View>
        </>
      ) : (
        <>
          <Surface padded={false} testID="setup-account-list">
            {accounts.map((account, index) => (
              <Fragment key={account.id}>
                {index > 0 && <ListDivider />}
                <AccountRow
                  account={account}
                  onPress={() => openSheet({ id: account.id })}
                  onDelete={() => update({ accounts: accounts.filter((a) => a.id !== account.id) })}
                />
              </Fragment>
            ))}
            <ListDivider />
            <View style={styles.addAnother}>
              <LinkButton
                icon="circle-plus"
                label={t('setup.accounts.addAnother')}
                onPress={addAnother}
                testID="setup-add-another"
              />
            </View>
          </Surface>
          <View style={[styles.netWorth, { backgroundColor: colors.fieldBg }]}>
            <View style={styles.netWorthRow}>
              <Text style={[typography.label, styles.flex, { color: colors.textSecondary }]}>
                {t('setup.accounts.startingNetWorth')}
              </Text>
              <AmountText
                value={total}
                size="tile"
                colored={false}
                sign="negativeOnly"
                code="after"
                testID="starting-net-worth"
              />
            </View>
            {unconverted.map((amount) => (
              <Text
                key={amount.currency}
                style={[typography.subhead, styles.right, { color: colors.textSecondary }]}
              >
                {t('setup.accounts.notConverted', {
                  amount: `${amount.currency} ${formatAmount(amount, 'negativeOnly')}`,
                })}
              </Text>
            ))}
            <View style={styles.note}>
              <Icon name="info" size={14} color={colors.textTertiary} />
              <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
                {t('setup.accounts.notIncome')}
              </Text>
            </View>
          </View>
        </>
      )}
    </StepLayout>
  );
}

function KindTile({ kind, title, hint }: { kind: SetupAccountKind; title: string; hint: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={() => openSheet({ kind })}
      testID={`setup-add-${kind}`}
      style={({ pressed }) => [
        styles.tile,
        { borderColor: colors.border, backgroundColor: colors.surface },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.tileTop}>
        <CategoryIcon
          icon={setupAccountIcon({ kind, institution: 'x' })}
          color={kind === 'credit_card' ? 'purple' : 'blue'}
          subtle
        />
        <RoundIconButton
          icon="plus"
          label={title}
          accent
          size={28}
          onPress={() => openSheet({ kind })}
        />
      </View>
      <Text style={[typography.headline, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[typography.subhead, { color: colors.textSecondary }]}>{hint}</Text>
    </Pressable>
  );
}

type AccountRowProps = { account: SetupAccount; onPress: () => void; onDelete: () => void };

function AccountRow({ account, onPress, onDelete }: AccountRowProps) {
  const { t } = useT();
  const isCard = account.kind === 'credit_card';
  const kind = t(isCard ? 'setup.account.card' : 'setup.account.cashBank');
  const last4 = account.cardTerms?.last4;
  return (
    <ListRow
      title={account.name}
      subtitle={`${last4 ? `••• ${last4} · ` : ''}${kind} · ${account.currency}`}
      leading={
        <CategoryIcon icon={setupAccountIcon(account)} color={account.color} size="medium" subtle />
      }
      trailing={
        <AmountText
          value={openingBalanceOf(account)}
          sign="negativeOnly"
          colored={isCard}
          code="below"
        />
      }
      onPress={onPress}
      accessibilityActions={[
        { name: 'edit', label: t('setup.accounts.edit') },
        { name: 'delete', label: t('setup.accounts.delete') },
      ]}
      onAccessibilityAction={(e) =>
        e.nativeEvent.actionName === 'delete' ? onDelete() : onPress()
      }
      testID={`setup-account-${account.name}`}
    />
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    textAlign: 'center',
  },
  right: {
    textAlign: 'right',
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  tile: {
    gap: spacing.xs,
    padding: spacing.gutter + 4,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  pressed: {
    opacity: 0.7,
  },
  addAnother: {
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.lg,
  },
  netWorth: {
    gap: spacing.md,
    padding: spacing.gutter,
    borderRadius: radius.list,
  },
  netWorthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
