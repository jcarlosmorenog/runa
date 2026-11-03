import { Tabs } from 'expo-router';

import { useServices } from '@/di';
import { useT } from '@/shared/i18n';
import { useSyncStatus } from '@/shared/sync-status';
import { useObservable } from '@/shared/use-observable';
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
  const services = useServices();
  // The Ledger tab shows how many scheduled entries are due (Flow 4 A).
  const due = useObservable(services.ledger.dueEntries(services.calendar.today()))?.length ?? 0;
  // Flow 9 A: a red dot on Settings until a sync problem is fixed.
  const syncProblem = useSyncStatus((s) => s.problem !== null);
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
            tabBarBadge:
              tab.name === 'index' && due > 0
                ? due
                : tab.name === 'settings' && syncProblem
                  ? ''
                  : undefined,
            tabBarIcon: ({ color }) => <Icon name={tab.icon} size={24} color={String(color)} />,
          }}
        />
      ))}
    </Tabs>
  );
}
