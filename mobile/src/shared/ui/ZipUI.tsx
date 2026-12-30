import type { ReactNode } from 'react';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { describeAge } from '../lib/dates';
import { createStyles } from '../lib/scale';
import { CampusArt } from './CampusArt';
import { Text } from './Text';
import { ArrowUpRight, RotateCw } from './icons';
import { UI } from './theme';

export function toneFor(pct: number): { fg: string; bg: string } {
  if (pct < 75) return { fg: UI.bad, bg: UI.badBg };
  if (pct < 80) return { fg: UI.warn, bg: UI.warnBg };
  return { fg: UI.good, bg: UI.goodBg };
}

export function ZipPageTitle({
  title,
  subtitle,
  savedAt,
  loading = false,
  onReload,
  extra,
}: {
  title: string;
  subtitle?: string;
  savedAt?: number;
  loading?: boolean;
  onReload?: () => void;
  extra?: ReactNode;
}) {
  const detail = subtitle ?? (savedAt ? `Updated ${describeAge(savedAt)}` : '');
  return (
    <View style={styles.titleRow}>
      <View style={styles.titleWrap}>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {detail ? <Text style={styles.sub}>{detail}</Text> : null}
      </View>
      {extra}
      {onReload ? (
        <TouchableOpacity style={styles.roundBtn} onPress={onReload} disabled={loading} hitSlop={8} accessibilityRole="button" accessibilityLabel="Reload">
          {loading ? <ActivityIndicator size="small" color={UI.blue} /> : <RotateCw size={17} color={UI.blue} />}
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function ZipRing({ percent, hasData }: { percent: number; hasData: boolean }) {
  const size = 78;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <View style={styles.ringWrap}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} fill="#102E6F" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#70F2D6"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={hasData ? offset : circumference}
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        <Text style={styles.ringText}>{hasData ? `${Number(clamped.toFixed(1))}%` : '—'}</Text>
      </View>
    </View>
  );
}

export function ZipOverallHero({
  percent,
  belowCount,
  hasData,
  showArt = true,
  onPress,
}: {
  percent: number;
  belowCount: number;
  hasData: boolean;
  showArt?: boolean;
  onPress?: () => void;
}) {
  const content = (
    <View style={styles.hero}>
      {showArt ? (
        <View style={styles.heroArt} pointerEvents="none">
          <CampusArt preserveAspectRatio="xMaxYMax slice" />
          <View style={styles.heroScrim} />
        </View>
      ) : null}
      <View style={styles.overall}>
        <ZipRing percent={percent} hasData={hasData} />
        <View style={styles.overallText}>
          <Text style={styles.overallTitle}>Overall attendance</Text>
          <Text style={styles.overallSub}>
            {!hasData ? 'No classes recorded' : belowCount ? `${belowCount} below 75%` : 'All subjects on track'}
          </Text>
        </View>
      </View>
      {onPress ? (
        <View style={styles.jump}>
          <ArrowUpRight size={15} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return <TouchableOpacity activeOpacity={0.9} onPress={onPress} accessibilityRole="button">{content}</TouchableOpacity>;
  }
  return content;
}

export function ZipSegments<T extends string>({
  items,
  active,
  onSelect,
}: {
  items: { value: T; label: string }[];
  active: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.segments}>
      {items.map(({ value, label }) => {
        const selected = value === active;
        return (
          <TouchableOpacity
            key={value}
            style={[styles.segBtn, selected && styles.segActive]}
            activeOpacity={0.8}
            onPress={() => onSelect(value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.segText, selected && styles.segTextActive]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = createStyles({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  titleWrap: { flex: 1, minWidth: 0 },
  title: { fontSize: 28, fontWeight: '800', color: UI.ink, letterSpacing: -0.9 },
  sub: { fontSize: 13, fontWeight: '500', color: UI.muted, marginTop: 2 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, alignItems: 'center', justifyContent: 'center' },
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: '#123887', borderRadius: 24, shadowColor: '#143D9C', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  heroArt: { position: 'absolute', right: -26, bottom: -6, width: '74%', opacity: 0.45 },
  heroScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(12,38,98,0.44)' },
  overall: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, paddingHorizontal: 18 },
  overallText: { flex: 1 },
  overallTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  overallSub: { fontSize: 13, color: '#DCEAFF', marginTop: 4, fontWeight: '500' },
  ringWrap: { width: 78, height: 78, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5 },
  jump: { position: 'absolute', right: 12, top: 12, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', backgroundColor: UI.bgTint, padding: 4, borderRadius: 16, gap: 3 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  segActive: { backgroundColor: UI.surface, shadowColor: '#113579', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  segText: { fontSize: 13, fontWeight: '600', color: '#54678B' },
  segTextActive: { color: UI.blue, fontWeight: '700' },
});
