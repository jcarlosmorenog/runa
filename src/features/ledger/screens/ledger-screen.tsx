import { ScrollView, StyleSheet, View } from 'react-native';

import { AppHeader, HiddenAmountsBanner, spacing, useTheme } from '@/ui';

import { DateNavigator } from '../components/date-navigator';
import { DayList } from '../components/day-list';
import { NetBalanceCard } from '../components/net-balance-card';
import { QuickAddCard } from '../components/quick-add-card';
import { SessionBanner } from '../components/session-banner';
import { ToConfirmBanner } from '../components/to-confirm-banner';

/** Flow 2 A: the home tab. Everything reads live from the local database, so no spinners. */
export function LedgerScreen() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <AppHeader />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        testID="ledger"
      >
        <DateNavigator />
        <HiddenAmountsBanner />
        <SessionBanner />
        <NetBalanceCard />
        <QuickAddCard />
        <ToConfirmBanner />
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
