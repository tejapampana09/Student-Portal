import { useCallback, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { session } from '@/portal/client';
import type { AttendanceSubject } from '@/portal/types';
import { listHistory, readHistory } from '@/records/history';
import { formatReadableDate } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { Text } from '@/shared/ui/Text';
import { toneFor, ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { ChevronDown, ChevronUp } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';

const ATT_SEGMENTS = [
  { value: 'attendance', label: 'Subjects' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'history', label: 'History' },
] as const;

export function HistoryScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const [dates, setDates] = useState<string[]>([]);
  const [open, setOpen] = useState<{ date: string; subjects: AttendanceSubject[] } | null>(null);

  useFocusEffect(useCallback(() => {
    setDates(account ? listHistory(account) : []);
  }, [account]));

  const toggle = (date: string) => setOpen(open?.date === date || !account ? null : { date, subjects: readHistory(account, date) ?? [] });

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]}>
      <ZipPageTitle title="Attendance" subtitle="Daily snapshots saved on this device" />
      <ZipSegments
        items={[...ATT_SEGMENTS]}
        active="history"
        onSelect={route => {
          if (route === 'attendance') router.navigate('/attendance');
          else if (route === 'hourly') router.navigate('/hourly');
        }}
      />

      {!dates.length ? (
        <View style={styles.emptyCard}>
          <Text style={styles.empty}>History starts with your first attendance sync.</Text>
        </View>
      ) : (
        dates.map(date => {
          const expanded = open?.date === date;
          const Icon = expanded ? ChevronUp : ChevronDown;
          return (
            <View key={date} style={styles.card}>
              <TouchableOpacity style={styles.head} onPress={() => toggle(date)} accessibilityRole="button" accessibilityState={{ expanded }}>
                <Text style={styles.date}>{formatReadableDate(date)}</Text>
                <Icon size={18} color={UI.blue} />
              </TouchableOpacity>
              {expanded ? open.subjects.map((subject, index) => {
                const pct = parseFloat(subject.attendance_percentage) || 0;
                const tone = toneFor(pct);
                return (
                  <View key={index} style={styles.row}>
                    <View style={styles.names}>
                      <Text style={styles.name} numberOfLines={1}>{subject.subject_name}</Text>
                      <Text style={styles.meta}>{subject.present} of {subject.classes_conducted}</Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.pct, { color: tone.fg }]}>{Number(pct.toFixed(1))}%</Text>
                    </View>
                  </View>
                );
              }) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 12 },
  emptyCard: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, padding: 24, alignItems: 'center' },
  empty: { textAlign: 'center', fontSize: 13, fontWeight: '600', color: UI.muted },
  card: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 15 },
  date: { fontSize: 15, fontWeight: '700', color: UI.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: UI.border },
  names: { flex: 1, minWidth: 0 },
  name: { fontSize: 13, fontWeight: '600', color: UI.ink },
  meta: { fontSize: 11, fontWeight: '500', color: UI.muted, marginTop: 2 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9 },
  pct: { fontSize: 12, fontWeight: '800' }
});