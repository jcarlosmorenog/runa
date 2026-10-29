import { Tabs } from 'expo-router';

import { useT } from '@/shared/i18n';
import { Icon, type IconName, useTheme } from '@/ui';

const TABS: readonly {
  name: string;
  title: 'ledger' | 'insights' | 'accounts' | 'settings';
  icon: IconName;
}[] = [
  { name: 'index', title: 'ledger', icon: 'wallet' },
  { name: 'insights', title: 'insights', icon: 'chart-column' },
  { name: 'accounts', title: 'accounts', icon: 'credit-card' },
  { name: 'settings', title: 'settings', icon: 'settings' },
];

/** Ledger · Insights · Accounts · Settings (Build plan §3). */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(`tabs.${tab.title}`),
            tabBarButtonTestID: `tab-${tab.title}`,
            tabBarIcon: ({ color }) => <Icon name={tab.icon} size={24} color={String(color)} />,
          }}
        />
      ))}
    </Tabs>
  );
}
