import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { formatPeriod } from '../lib/dates';
import type { Point } from '../lib/report';

export type Measure = 'users' | 'newUsers' | 'views';

interface TrendChartProps {
  points: Point[];
  measure: Measure;
  unit: string;
}

const HEIGHT = 140;
const MIN_BAR = 10;
const MAX_BAR = 24;

export function TrendChart({ points, measure, unit }: TrendChartProps) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const top = Math.max(1, ...points.map(point => point[measure]));
  const current = points.find(point => point.period === chosen) ?? points[points.length - 1];
  const slot = Math.max(MIN_BAR, points.length ? width / points.length : 0);
  if (!current) return null;

  return (
    <View>
      <Text style={styles.value} accessibilityLiveRegion="polite">{current[measure].toLocaleString()} <Text style={styles.unit}>{unit} | {formatPeriod(current.period)}</Text></Text>
      <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        <Text style={styles.top}>{top.toLocaleString()}</Text>
        {width ? (
          <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
            <View>
              <View style={styles.bars}>
                {points.map(point => {
                  const value = point[measure];
                  return (
                    <TouchableOpacity key={point.period} style={[styles.slot, { width: slot }]} onPress={() => setChosen(point.period)} activeOpacity={0.7} accessibilityLabel={`${formatPeriod(point.period)}: ${value} ${unit}`}>
                      <View style={[styles.bar, { width: Math.min(MAX_BAR, slot - 2), height: value ? Math.max(3, (value / top) * HEIGHT) : 0 }, point.period !== current.period && styles.faded]} />
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View style={styles.ends}>
                <Text style={styles.end}>{formatPeriod(points[0].period)}</Text>
                {points.length > 1 ? <Text style={styles.end}>{formatPeriod(points[points.length - 1].period)}</Text> : null}
              </View>
            </View>
          </ScrollView>
        ) : null}
      </View>
    </View>
  );
}

const styles = createStyles({
  value: { fontSize: 22, fontWeight: '900', color: '#12213F' },
  unit: { fontSize: 12, fontWeight: '600', color: '#61718C' },
  frame: { marginTop: 12, minHeight: HEIGHT + 40 },
  top: { fontSize: 10, fontWeight: '600', color: '#78869C', borderBottomWidth: 1, borderBottomColor: '#EAF1FF', paddingBottom: 2 },
  bars: { height: HEIGHT, flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#C2D0E6' },
  slot: { height: HEIGHT, justifyContent: 'flex-end', alignItems: 'center' },
  bar: { backgroundColor: '#2563EB', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  faded: { opacity: 0.45 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  end: { fontSize: 10, fontWeight: '600', color: '#78869C' }
});