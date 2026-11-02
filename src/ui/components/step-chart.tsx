import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../tokens';

type StepChartProps = {
  /** Oldest first; x is any increasing number (e.g. a day count), y the value. */
  points: readonly { x: number; y: number }[];
  /** Spoken instead of the drawing: what it shows, first and last value. */
  accessibilityLabel: string;
  height?: number;
  testID?: string;
};

const PAD = 6;

/**
 * Flow 5 G · Value history: one series as steps (a value holds until the next revaluation), a 2 px
 * accent line scaled to the values' range, a marker on today's value. The list below it is the
 * table view.
 */
export function StepChart({ points, accessibilityLabel, height = 72, testID }: StepChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  if (points.length === 0) return null;

  // Steps on one day spread evenly; otherwise x follows the dates.
  const sameDay = points.every((p) => p.x === points[0]!.x);
  const xs = points.map((p, i) => (sameDay ? i : p.x));
  const ys = points.map((p) => p.y);
  const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
  // The values' own range (a line, not an area), so a −4 % revaluation still shows.
  const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
  const sx = (x: number) =>
    maxX === minX ? PAD : PAD + ((x - minX) / (maxX - minX)) * (width - PAD * 3);
  const sy = (y: number) =>
    maxY === minY ? height / 2 : PAD + (1 - (y - minY) / (maxY - minY)) * (height - PAD * 2);
  const end = width - PAD;

  let line = `M ${sx(xs[0]!)} ${sy(ys[0]!)}`;
  xs.slice(1).forEach((x, i) => {
    line += ` H ${sx(x)} V ${sy(ys[i + 1]!)}`;
  });
  line += ` H ${end}`;
  const last = points.at(-1)!;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ height }}
      testID={testID}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Path
            d={line}
            stroke={colors.accent}
            strokeWidth={2}
            fill="none"
            strokeLinejoin="round"
          />
          <Circle
            cx={end}
            cy={sy(last.y)}
            r={4}
            fill={colors.accent}
            stroke={colors.surface}
            strokeWidth={2}
          />
        </Svg>
      )}
    </View>
  );
}
