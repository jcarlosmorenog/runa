import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { type AccountDraftKind, accountDraftIcon } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { useT } from '@/shared/i18n';
import {
  AccountFormSheet,
  CategoryIcon,
  HeaderButton,
  Icon,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

const KINDS: readonly { kind: AccountDraftKind; color: string }[] = [
  { kind: 'cash_bank', color: 'blue' },
  { kind: 'credit_card', color: 'purple' },
];

/** Flow 5 B: pick a type, fill one sheet. Loans, investments and assets join with their cards. */
export function NewAccountSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const [kind, setKind] = useState<AccountDraftKind | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  if (kind) {
    return (
      <AccountFormSheet
        kind={kind}
        nameError={nameError}
        onCancel={() => router.back()}
        onSubmit={async (fields) => {
          try {
            await services.createAccount({
              ...fields,
              id: services.newId(),
              openingId: services.newId(),
            });
            router.back();
            toast.show({ message: t('accounts.added') });
          } catch (error) {
            if (error instanceof DomainError && error.code === 'duplicate_name') {
              setNameError(t('accountForm.nameTaken', { name: fields.name }));
              return;
            }
            toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
          }
        }}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="account-cancel"
        />
        <Text
          accessibilityRole="header"
          style={[typography.headline, { color: colors.textPrimary }]}
        >
          {t('accounts.newTitle')}
        </Text>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.content}>
        <Text style={[typography.largeTitle, styles.question, { color: colors.textPrimary }]}>
          {t('accounts.question')}
        </Text>
        <View style={styles.grid}>
          {KINDS.map((item) => {
            const title = t(
              item.kind === 'credit_card' ? 'accountForm.card' : 'accountForm.cashBank',
            );
            const hint = t(
              item.kind === 'credit_card' ? 'accountForm.cardHint' : 'accountForm.cashBankHint',
            );
            return (
              <Pressable
                key={item.kind}
                accessibilityRole="button"
                accessibilityLabel={`${title}. ${hint}`}
                onPress={() => setKind(item.kind)}
                testID={`new-${item.kind}`}
                style={({ pressed }) => [
                  styles.tile,
                  { borderColor: colors.border },
                  pressed && styles.pressed,
                ]}
              >
                <CategoryIcon
                  icon={accountDraftIcon({ kind: item.kind, institution: 'bank' })}
                  color={item.color}
                />
                <Text style={[typography.body, { color: colors.textPrimary }]}>{title}</Text>
                <Text style={[typography.subhead, { color: colors.textSecondary }]}>{hint}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.note}>
          <Icon name="info" size={14} color={colors.textTertiary} />
          <Text style={[typography.subhead, styles.flex, { color: colors.textSecondary }]}>
            {t('accounts.later')}
          </Text>
        </View>
      </View>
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
  headerSpacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl + 4,
    padding: spacing.gutter + 4,
  },
  question: {
    fontSize: 22,
  },
  grid: {
    flexDirection: 'row',
    gap: spacing.xl,
  },
  tile: {
    flex: 1,
    gap: spacing.sm,
    padding: spacing.gutter,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  pressed: {
    opacity: 0.7,
  },
  note: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
});
