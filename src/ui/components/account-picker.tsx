import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AccountType } from '@/domain/accounts';
import type { AccountBalance } from '@/domain/ports';
import { useT } from '@/shared/i18n';

import { Icon } from '../primitives/icon';
import { Surface } from '../primitives/surface';
import { spacing, useTheme } from '../tokens';
import { AmountText } from './amount-text';
import { CategoryIcon } from './category-icon';
import { ListDivider, ListRow } from './list-row';
import { SectionLabel } from './section-label';

const GROUPS: readonly { key: 'cashAndBank' | 'creditCards'; types: readonly AccountType[] }[] = [
  { key: 'cashAndBank', types: ['cash', 'bank'] },
  { key: 'creditCards', types: ['credit_card'] },
];

type AccountPickerProps = {
  accounts: readonly AccountBalance[];
  selectedId?: string;
  onSelect: (accountId: string) => void;
};

/** Flow 2 B: accounts grouped by type, with icon, `type · currency` and balance. */
export function AccountPicker({ accounts, selectedId, onSelect }: AccountPickerProps) {
  const { colors } = useTheme();
  const { t } = useT();
  return (
    <View>
      {GROUPS.map((group) => {
        const rows = accounts.filter((a) => group.types.includes(a.account.type));
        if (rows.length === 0) return null;
        return (
          <View key={group.key} style={styles.group}>
            <SectionLabel>{t(`pickers.${group.key}`)}</SectionLabel>
            <Surface padded={false}>
              {rows.map(({ account, balance }, index) => (
                <Fragment key={account.id}>
                  {index > 0 && <ListDivider />}
                  <ListRow
                    title={account.name}
                    subtitle={`${t(`pickers.accountType.${account.type}`)} · ${account.currency}`}
                    leading={<CategoryIcon icon={account.icon} color={account.color} />}
                    trailing={
                      <View style={styles.trailing}>
                        <AmountText
                          value={balance}
                          sign="negativeOnly"
                          colored={balance.amountMinor < 0}
                        />
                        {account.id === selectedId && (
                          <Icon name="check" size={20} color={colors.accent} />
                        )}
                      </View>
                    }
                    selected={account.id === selectedId}
                    onPress={() => onSelect(account.id)}
                    testID={`account-${account.name}`}
                  />
                </Fragment>
              ))}
            </Surface>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    paddingHorizontal: spacing.gutter,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
