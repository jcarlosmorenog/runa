import { selectionAsync } from 'expo-haptics';
import { type ReactNode, useRef, useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '../tokens';

/** Below this, a hold that ends without moving is a long press (opens the menu), not a drag. */
const DRAG_SLOP = 8;
const LIFT_AFTER_MS = 350;

type Item = { key: string };

type ReorderableListProps<T extends Item> = {
  items: readonly T[];
  /** Renders one item; `dragHandle` wraps the part that lifts it (a row). */
  renderItem: (item: T, dragHandle: (child: ReactNode) => ReactNode, index: number) => ReactNode;
  onReorder: (key: string, toIndex: number) => void;
  /** A hold released without moving (Flow 7 A: Edit · Hide · Delete). */
  onLongPress?: (key: string) => void;
};

/**
 * Hold to lift, drag to move (Flow 7 design decision: no Edit mode). Rows move out of the way as
 * the lifted one passes; the order is committed on release.
 */
export function ReorderableList<T extends Item>({
  items,
  renderItem,
  onReorder,
  onLongPress,
}: ReorderableListProps<T>) {
  const heights = useRef<Record<string, number>>({});
  const [dragging, setDragging] = useState<{ key: string; from: number; height: number } | null>(
    null,
  );
  const [target, setTarget] = useState(0);
  const translation = useSharedValue(0);

  // Where the lifted item would land for a given vertical move.
  const targetFor = (from: number, dy: number) => {
    let index = from;
    let moved = dy;
    while (moved > 0 && index < items.length - 1) {
      const next = heights.current[items[index + 1]!.key] ?? 0;
      if (moved < next / 2) break;
      moved -= next;
      index += 1;
    }
    while (moved < 0 && index > 0) {
      const prev = heights.current[items[index - 1]!.key] ?? 0;
      if (-moved < prev / 2) break;
      moved += prev;
      index -= 1;
    }
    return index;
  };

  const draggedHeight = dragging?.height ?? 0;
  const shiftFor = (index: number) => {
    if (!dragging || index === dragging.from) return 0;
    if (dragging.from < index && index <= target) return -draggedHeight;
    if (target <= index && index < dragging.from) return draggedHeight;
    return 0;
  };

  return (
    <View>
      {items.map((item, index) => (
        <ReorderableItem
          key={item.key}
          lifted={dragging?.key === item.key}
          shift={shiftFor(index)}
          translation={translation}
          onLayout={(e) => (heights.current[item.key] = e.nativeEvent.layout.height)}
          onLift={() => {
            translation.value = 0;
            setDragging({ key: item.key, from: index, height: heights.current[item.key] ?? 0 });
            setTarget(index);
            void selectionAsync();
          }}
          onMove={(dy) => {
            translation.value = dy;
            setTarget(targetFor(index, dy));
          }}
          onDrop={(dy) => {
            const to = targetFor(index, dy);
            setDragging(null);
            translation.value = 0;
            if (Math.abs(dy) < DRAG_SLOP) onLongPress?.(item.key);
            else if (to !== index) onReorder(item.key, to);
          }}
        >
          {(handle) => renderItem(item, handle, index)}
        </ReorderableItem>
      ))}
    </View>
  );
}

type ReorderableItemProps = {
  lifted: boolean;
  shift: number;
  translation: { value: number };
  onLayout: (e: LayoutChangeEvent) => void;
  onLift: () => void;
  onMove: (dy: number) => void;
  onDrop: (dy: number) => void;
  children: (handle: (child: ReactNode) => ReactNode) => ReactNode;
};

function ReorderableItem({
  lifted,
  shift,
  translation,
  onLayout,
  onLift,
  onMove,
  onDrop,
  children,
}: ReorderableItemProps) {
  const { colors } = useTheme();
  const pan = usePanGesture({
    activateAfterLongPress: LIFT_AFTER_MS,
    runOnJS: true,
    onActivate: () => onLift(),
    onUpdate: (e) => onMove(e.translationY),
    onDeactivate: (e) => onDrop(e.translationY),
  });
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: lifted ? translation.value : withTiming(shift, { duration: 150 }) },
      { scale: withTiming(lifted ? 1.02 : 1, { duration: 120 }) },
    ],
    zIndex: lifted ? 10 : 0,
  }));
  return (
    <Animated.View
      onLayout={onLayout}
      style={[
        style,
        lifted && {
          backgroundColor: colors.surface,
          shadowColor: colors.shadow,
          shadowOpacity: 1,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
        },
      ]}
    >
      {children((child) => (
        <GestureDetector gesture={pan}>
          <View>{child}</View>
        </GestureDetector>
      ))}
    </Animated.View>
  );
}
