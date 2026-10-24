import { StyleSheet, Text, View } from 'react-native';

// Placeholder until the Ledger home (Flow 2) lands.
export default function Index() {
  return (
    <View style={styles.container}>
      <Text
        testID="home-mark"
        accessibilityRole="header"
        accessibilityLabel="Runa"
        style={styles.mark}
      >
        ᚠ
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    fontSize: 64,
  },
});
