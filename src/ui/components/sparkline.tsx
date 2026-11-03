import { useState } from 'react';
import { type GestureResponderEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { typography, useTheme } from '../tokens';

type SparklineProps = {
  /** Oldest first. */
  values: readonly number[];
  /** Under the chart: first and last label (Nov 2025 · Oct 2026). */
  firstLabel: string;
  lastLabel: string;
  /** The spoken summary; the chart itself is one element. */
  accessibilityLabel: string;
  /** Touch and drag scrubs the points; null when lifted. */
  onSelect?: (index: number | null) => void;
  selected?: number | null;
  height?: number;
  testID?: string;
};

const PAD = 6;

/**
 * Flow 8 · Net worth sparkline: one 2 px accent line on the values' own range with a light area,
 * the latest point marked (8 px, surface ring). Touch and drag shows a guide on the nearest point.
 */
export function Sparkline({
  values,
  firstLabel,
  lastLabel,
  accessibilityLabel,
  onSelect,
  selected = null,
  height = 56,
  testID,
}: SparklineProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) =>
    values.length < 2 ? width - PAD : PAD + (i / (values.length - 1)) * (width - PAD * 2);
  const y = (v: number) =>
    max === min ? height / 2 : PAD + (1 - (v - min) / (max - min)) * (height - PAD * 2);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  const line = values.length > 1 ? `M${points.join(' L')}` : '';
  const area =
    values.length > 1 ? `${line} L${x(values.length - 1)},${height} L${x(0)},${height} Z` : '';
  const last = values.length - 1;
  const marked = selected ?? last;

  const pick = (event: GestureResponderEvent) => {
    if (!onSelect || values.length < 2 || width === 0) return;
    const at = event.nativeEvent.locationX;
    const index = Math.round(((at - PAD) / (width - PAD * 2)) * (values.length - 1));
    onSelect(Math.max(0, Math.min(last, index)));
  };

  return (
    <View testID={testID}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={{ height }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => !!onSelect}
        onMoveShouldSetResponder={() => !!onSelect}
        onResponderGrant={pick}
        onResponderMove={pick}
        onResponderRelease={() => onSelect?.(null)}
        onResponderTerminate={() => onSelect?.(null)}
      >
        {width > 0 && values.length > 0 && (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="sparkline-area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.16} />
                <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {values.length === 1 && (
              <Line
                x1={PAD}
                x2={width - PAD}
                y1={height / 2}
                y2={height / 2}
                stroke={colors.border}
                strokeWidth={1}
              />
            )}
            {area !== '' && <Path d={area} fill="url(#sparkline-area)" />}
            {line !== '' && (
              <Path
                d={line}
                stroke={colors.accent}
                strokeWidth={2}
                fill="none"
                strokeLinejoin="round"
              />
            )}
            {selected !== null && (
              <Line
                x1={x(selected)}
                x2={x(selected)}
                y1={0}
                y2={height}
                stroke={colors.textTertiary}
                strokeWidth={1}
              />
            )}
            <Circle
              cx={x(marked)}
              cy={y(values[marked]!)}
              r={4}
              fill={colors.accent}
              stroke={colors.surface}
              strokeWidth={2}
            />
          </Svg>
        )}
      </View>
      <View style={styles.labels}>
        <Text style={[typography.code, { color: colors.textTertiary }]}>{firstLabel}</Text>
        <Text style={[typography.code, { color: colors.textTertiary }]}>{lastLabel}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
});
