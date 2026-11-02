import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { spacing, useTheme } from '../tokens';

/**
 * A Done bar riding on top of the keyboard: the decimal pad has no return key (Flow 2 B uses it
 * for every amount). Render once at the app root, so its bottom matches the keyboard's top.
 */
export function KeyboardDoneBar({
  label,
  testID = 'keyboard-done',
}: {
  label: string;
  /** A sheet's own bar gets its own id, so tests don't tap the root one behind the sheet. */
  testID?: string;
}) {
  const { colors } = useTheme();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', (e) =>
      setHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardWillHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (height === 0) return null;
  return (
    <View
      // Only Done takes touches: with a hardware keyboard the bar sits over the screen's footer.
      pointerEvents="box-none"
      style={[
        styles.bar,
        { bottom: height, backgroundColor: colors.fieldBg, borderColor: colors.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => Keyboard.dismiss()}
        hitSlop={10}
        testID={testID}
      >
        <Text style={[styles.label, { color: colors.accent }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'flex-end',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.gutter,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
  },
});
