import { ScrollView, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/ui';

import { DateNavigator } from '../components/date-navigator';
import { DayList } from '../components/day-list';
import { LedgerHeader } from '../components/ledger-header';
import { NetBalanceCard } from '../components/net-balance-card';
import { QuickAddCard } from '../components/quick-add-card';

/** Flow 2 A: the home tab. Everything reads live from the local database, so no spinners. */
export function LedgerScreen() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <LedgerHeader />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        testID="ledger"
      >
        <DateNavigator />
        <NetBalanceCard />
        <QuickAddCard />
        <DayList />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingBottom: 96,
  },
});
