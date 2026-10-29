import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing, useTheme } from '../tokens';

/** "1 USD = 18.42 MXN · calculated" with the Banxico reference under it (Flow 3 C). */
export function RatePill({
  rate,
  tag,
  reference,
  testID,
}: {
  rate: string;
  tag: string;
  reference: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessible testID={testID} style={[styles.pill, { backgroundColor: colors.rateBg }]}>
      <View style={styles.line}>
        <Text style={[styles.rate, { color: colors.rateText }]}>{rate}</Text>
        <Text style={[styles.tag, { color: colors.rateTag }]}>{tag}</Text>
      </View>
      <Text style={[styles.reference, { color: colors.textSecondary }]}>{reference}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexShrink: 1,
    gap: 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.field,
  },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  rate: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tag: {
    fontSize: 12,
    fontWeight: '600',
  },
  reference: {
    fontSize: 11,
    fontWeight: '500',
  },
});
