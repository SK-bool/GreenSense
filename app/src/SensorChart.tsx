import { useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import type { Sensor } from './alert';
import {
  linePath, nearestPoint, RANGES, scale, timeTicks, valueTicks, type Point, type Range, type Stats,
} from './chart';
import { formatNumber, shared, useColors } from './theme';

const HEIGHT = 190;

type Props = { sensor: Sensor; points: Point[]; stats: Stats | null; range: Range; now: number };

export function SensorChart({ sensor, points, stats, range, now }: Props) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const [touchX, setTouchX] = useState<number | null>(null);

  const color = colors.sensors[sensor.key];
  const values = points.map(([, value]) => value);
  const ticks = valueTicks(Math.min(sensor.threshold, ...values), Math.max(sensor.threshold, ...values));
  const from = now - RANGES[range] * 3600e3;
  const box = { left: 38, right: width - 8, top: 8, bottom: HEIGHT - 24 };
  const x = (time: number) => scale(time, from, now, box.left, box.right);
  const y = (value: number) => scale(value, ticks[0], ticks[ticks.length - 1], box.bottom, box.top);

  const selected = touchX === null ? null : nearestPoint(points, scale(touchX, box.left, box.right, from, now));
  const touch = (event: GestureResponderEvent) => setTouchX(event.nativeEvent.locationX);
  const release = () => setTouchX(null);

  const formatTick = (time: number) =>
    range === '7d'
      ? new Date(time).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })
      : new Date(time).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

  const summary = stats
    ? `Laagste ${formatNumber(stats.min)}, gemiddeld ${formatNumber(stats.avg)}, hoogste ${formatNumber(stats.max)} ${sensor.unit}`
    : 'Geen metingen in deze periode';

  return (
    <View style={[shared.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Text style={[shared.heading, { color: colors.text }]}>{sensor.name}</Text>
      <Text style={{ color: colors.muted }}>
        {selected
          ? `${new Date(selected[0]).toLocaleString('nl-NL', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}: ${formatNumber(selected[1])} ${sensor.unit}`
          : `Stippellijn: drempel ${formatNumber(sensor.threshold, 0)} ${sensor.unit}`}
      </Text>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Grafiek van ${sensor.name}. ${summary}`}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => points.length > 0}
        onResponderGrant={touch}
        onResponderMove={touch}
        onResponderRelease={release}
        onResponderTerminate={release}
        style={styles.plot}
      >
        {width > 0 && (
          // Zonder pointerEvents zou de aanraakpositie gelden voor het geraakte onderdeel, niet voor de grafiek.
          <View pointerEvents="none">
            <Svg width={width} height={HEIGHT}>
              {ticks.map((tick) => (
                <Line key={tick} x1={box.left} x2={box.right} y1={y(tick)} y2={y(tick)} stroke={colors.line} />
              ))}
              {ticks.map((tick) => (
                <SvgText key={tick} x={box.left - 6} y={y(tick) + 4} fontSize={11} textAnchor="end" fill={colors.muted}>
                  {String(tick).replace('.', ',')}
                </SvgText>
              ))}
              {timeTicks(from, now, range).map((tick) => (
                <SvgText key={tick} x={Math.min(Math.max(x(tick), box.left + 8), box.right - 14)} y={HEIGHT - 6} fontSize={11} textAnchor="middle" fill={colors.muted}>
                  {formatTick(tick)}
                </SvgText>
              ))}
              <Line x1={box.left} x2={box.right} y1={y(sensor.threshold)} y2={y(sensor.threshold)} stroke={colors.muted} strokeDasharray="5 4" />
              <Path d={linePath(points, x, y)} stroke={color} strokeWidth={2} strokeLinejoin="round" fill="none" />
              {selected && (
                <>
                  <Line x1={x(selected[0])} x2={x(selected[0])} y1={box.top} y2={box.bottom} stroke={colors.muted} />
                  <Circle cx={x(selected[0])} cy={y(selected[1])} r={5} fill={color} stroke={colors.surface} strokeWidth={2} />
                </>
              )}
            </Svg>
          </View>
        )}
      </View>

      {stats ? (
        <View style={styles.stats}>
          {([['Laagste', stats.min], ['Gemiddeld', stats.avg], ['Hoogste', stats.max]] as const).map(([label, value]) => (
            <View key={label}>
              <Text style={{ color: colors.muted }}>{label}</Text>
              <Text style={[shared.heading, { color: colors.text }]}>{formatNumber(value)} {sensor.unit}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={{ color: colors.muted }}>{summary}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { height: HEIGHT },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
});
