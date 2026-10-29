import { StyleSheet, View } from 'react-native';

import type { IconName } from '../icons/registry';
import { useTheme } from '../tokens';
import { EmptyState } from './empty-state';

/** Stand-in for a tab whose flow isn't built yet. */
export function PlaceholderScreen({
  icon,
  title,
  message,
}: {
  icon: IconName;
  title: string;
  message: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.screenBg }]}>
      <EmptyState icon={icon} title={title} message={message} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
  },
});
