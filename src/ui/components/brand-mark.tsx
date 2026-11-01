import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../tokens';

/** The ᚠ mark on the accent tile: Ledger header (26 pt), All set (88 pt). */
export function BrandMark({ size = 26, testID }: { size?: number; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.mark,
        { width: size, height: size, borderRadius: size * 0.27, backgroundColor: colors.accent },
      ]}
    >
      <Text testID={testID} style={{ fontSize: size * 0.58, color: colors.onColor }}>
        ᚠ
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
