import { StyleSheet, View } from 'react-native';

import { useTheme } from '../tokens';

type SegmentBarProps = {
  /** Shares (any positive numbers) and their colors, in their fixed order. */
  segments: readonly { share: number; color: string }[];
  accessibilityLabel: string;
  testID?: string;
};

/**
 * A stacked bar of parts (Flow 8 · Assets): 2 px surface gaps between segments, rounded ends;
 * the rows under it carry the labels and amounts.
 */
export function SegmentBar({ segments, accessibilityLabel, testID }: SegmentBarProps) {
  const { colors } = useTheme();
  const shown = segments.filter((s) => s.share > 0);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.bar, { backgroundColor: colors.fieldBg }]}
      testID={testID}
    >
      {shown.map((segment, index) => (
        <View
          key={index}
          style={[
            styles.segment,
            { flexGrow: segment.share, backgroundColor: segment.color },
            index > 0 && { marginLeft: 2 },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    height: 8,
    overflow: 'hidden',
    borderRadius: 4,
  },
  segment: {
    flexBasis: 0,
    borderRadius: 2,
  },
});
