import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { formatAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  HeaderButton,
  Icon,
  type IconName,
  Notice,
  radius,
  spacing,
  typography,
  useTheme,
} from '@/ui';

import { useAccountActions } from '../hooks/use-account-actions';

/** Flow 5 H · Archive blocked: only at zero; offers the two ways to get there. */
export function ArchiveAccountSheet() {
  const { colors } = useTheme();
  const { t } = useT();
  const services = useServices();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detail = useObservable(services.ledger.account(id));
  const actions = useAccountActions(detail);
  if (!detail) return null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <HeaderButton
          label={t('edit.cancel')}
          onPress={() => router.back()}
          testID="archive-cancel"
        />
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[typography.headline, styles.title, { color: colors.textPrimary }]}
        >
          {t('accounts.archiveSheetTitle', { name: detail.account.name })}
        </Text>
        <View style={styles.spacer} />
      </View>
      <View style={styles.content}>
        <Notice
          tone="warning"
          text={t('accounts.archiveBlocked', {
            amount: formatAmount(detail.balance, 'negativeOnly'),
          })}
          testID="archive-blocked"
        />
        <Text style={[typography.body, styles.explain, { color: colors.textSecondary }]}>
          {t('accounts.archiveExplain')}
        </Text>
        <View style={styles.buttons}>
          <Choice
            icon="arrow-left-right"
            label={t('accounts.transfer')}
            onPress={() => {
              router.back();
              actions.quickAdd('transfer');
            }}
            testID="archive-transfer"
          />
          <Choice
            icon="sliders-horizontal"
            label={t('accounts.menuAdjust')}
            onPress={() => router.replace({ pathname: '/account/adjust', params: { id } })}
            testID="archive-adjust"
          />
        </View>
      </View>
    </View>
  );
}

type ChoiceProps = { icon: IconName; label: string; onPress: () => void; testID: string };

function Choice({ icon, label, onPress, testID }: ChoiceProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.choice,
        { backgroundColor: colors.fieldBg },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} size={18} color={colors.textPrimary} />
      <Text style={[typography.body, { color: colors.textPrimary }]}>{label}</Text>
    </Pressable>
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
  title: {
    flexShrink: 1,
  },
  spacer: {
    width: 56,
  },
  content: {
    gap: spacing.xl,
    padding: spacing.gutter + 4,
  },
  explain: {
    fontWeight: '400',
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  choice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    minHeight: 48,
    borderRadius: radius.button,
  },
  pressed: {
    opacity: 0.7,
  },
});
