import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import {
  CategoryIcon,
  Icon,
  ListDivider,
  ListRow,
  Surface,
  radius,
  spacing,
  typography,
  useTheme,
  useToast,
} from '@/ui';

/** Flow 5 H: Archived (n) at the bottom of the Accounts tab; each row can be unarchived. */
export function ArchivedAccounts() {
  const { colors } = useTheme();
  const { t } = useT();
  const toast = useToast();
  const services = useServices();
  const archived = useObservable(services.ledger.archivedAccounts()) ?? [];
  const [open, setOpen] = useState(false);
  if (archived.length === 0) return null;

  return (
    <View style={styles.section}>
      <Surface padded={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          testID="archived-toggle"
          style={styles.toggle}
        >
          <Icon name="archive" size={16} color={colors.textSecondary} />
          <Text style={[typography.body, styles.flex, { color: colors.textSecondary }]}>
            {t('accounts.archivedSection', { count: archived.length })}
          </Text>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textTertiary} />
        </Pressable>
        {open &&
          archived.map(({ account }) => (
            <View key={account.id}>
              <ListDivider />
              <ListRow
                title={account.name}
                subtitle={`${t(`pickers.accountType.${account.type}`)} · ${account.currency}`}
                leading={<CategoryIcon icon={account.icon} color="gray" subtle />}
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('accounts.unarchive')} ${account.name}`}
                    hitSlop={8}
                    onPress={async () => {
                      await services.unarchiveAccount(account.id);
                      toast.show({
                        message: t('accounts.unarchived', { name: account.name }),
                        icon: 'archive-restore',
                      });
                    }}
                    testID={`unarchive-${account.name}`}
                    style={[styles.pill, { backgroundColor: colors.accentSoft }]}
                  >
                    <Text style={[typography.subhead, styles.pillLabel, { color: colors.accent }]}>
                      {t('accounts.unarchive')}
                    </Text>
                  </Pressable>
                }
              />
            </View>
          ))}
      </Surface>
      {open && (
        <Text style={[typography.subhead, styles.note, { color: colors.textSecondary }]}>
          {t('accounts.archivedNote')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.gutter,
  },
  flex: {
    flex: 1,
  },
  pill: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  pillLabel: {
    fontWeight: '600',
  },
  note: {
    paddingHorizontal: spacing.xs,
  },
});
