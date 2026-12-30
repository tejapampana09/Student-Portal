import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { TimetableDay } from '@/portal/types';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { UI } from '@/shared/ui/theme';
import { countdown, currentClasses, type ClassPeriod } from '../lib/timetable';

interface ClassStatusProps {
  timetable: TimetableDay[];
  names: Map<string, string>;
}

export function ClassStatus({ timetable, names }: ClassStatusProps) {
  const [now, setNow] = useState(() => new Date());

  useFocusEffect(useCallback(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []));

  const { ongoing, upcoming } = currentClasses(timetable, now);
  const card = (label: string, fallback: string, period: ClassPeriod | null, target: number, active: boolean) => (
    <View style={[styles.card, active && styles.active]}>
      <View style={styles.head}>
        <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
        {period ? <Text style={styles.timer}>{countdown(target, now)}</Text> : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>{period ? names.get(period.code) ?? period.code : fallback}</Text>
      {period ? <Text style={styles.meta}>{[period.slot, period.venue].filter(Boolean).join(' · ')}</Text> : null}
    </View>
  );

  return (
    <View style={styles.row}>
      {card(ongoing ? 'Ongoing' : 'No current class', 'Free time', ongoing, ongoing?.end ?? 0, !!ongoing)}
      {card('Upcoming', 'No more classes', upcoming, upcoming?.start ?? 0, false)}
    </View>
  );
}

const styles = createStyles({
  row: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, padding: 14, backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, minHeight: 90 },
  active: { borderColor: UI.blue, borderWidth: 2 },
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  label: { flexShrink: 1, fontSize: 10, fontWeight: '800', color: UI.muted, textTransform: 'uppercase', letterSpacing: 0.4 },
  labelActive: { color: UI.blue },
  timer: { fontSize: 10, fontWeight: '800', color: UI.blue, backgroundColor: UI.bgSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  title: { fontSize: 13, fontWeight: '700', color: UI.ink, lineHeight: 17 },
  meta: { fontSize: 11, color: UI.muted, marginTop: 4, fontWeight: '600' }
});