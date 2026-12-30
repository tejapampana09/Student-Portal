import { useCallback, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { session } from '@/portal/client';
import type { AttendanceSubject } from '@/portal/types';
import { listHistory, readHistory } from '@/records/history';
import { formatReadableDate, getIsoDateString } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { Calendar, ChevronDown, ChevronUp, History } from '@/shared/ui/icons';
import { useChromePadding } from '@/shared/ui/theme';

const ATT_TABS = [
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
  const today = getIsoDateString();

  useFocusEffect(useCallback(() => {
    const list = account ? listHistory(account) : [];
    setDates(list);
    if (account && list.length && !open) {
      setOpen({ date: list[0], subjects: readHistory(account, list[0]) ?? [] });
    }
  }, [account, open]));

  const toggle = (date: string) => setOpen(open?.date === date || !account ? null : { date, subjects: readHistory(account, date) ?? [] });

  return (
    <ScrollView contentContainerStyle={[styles.content, chrome]}>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Attendance History</Text>
        <Text style={styles.subtitle}>
          {dates.length ? `${dates.length} daily snapshot${dates.length === 1 ? '' : 's'} saved on this device` : 'Daily snapshots saved on this device'}
        </Text>
      </View>

      <SegmentTabs
        items={ATT_TABS}
        active="history"
        onSelect={route => {
          if (route === 'attendance') router.navigate('/attendance');
          else if (route === 'hourly') router.navigate('/hourly');
        }}
      />

      {!dates.length ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <History size={22} color="#2563EB" />
          </View>
          <Text style={styles.emptyTitle}>No snapshots yet</Text>
          <Text style={styles.empty}>History starts automatically with your first attendance sync.</Text>
        </View>
      ) : (
        <View style={styles.groupedCard}>
          {dates.map((date, idx) => {
            const expanded = open?.date === date;
            const isToday = date === today;
            const Icon = expanded ? ChevronUp : ChevronDown;
            const last = idx === dates.length - 1;
            return (
              <View key={date} style={!last && styles.cardDivider}>
                <TouchableOpacity style={styles.head} activeOpacity={0.75} onPress={() => toggle(date)} accessibilityRole="button" accessibilityState={{ expanded }}>
                  <View style={styles.headLeft}>
                    <View style={styles.calBadge}>
                      <Calendar size={15} color={isToday ? '#2563EB' : '#64748B'} />
                    </View>
                    <View style={styles.headText}>
                      <View style={styles.dateRow}>
                        <Text style={styles.date}>{formatReadableDate(date)}</Text>
                        {isToday ? (
                          <View style={styles.todayBadge}>
                            <Text style={styles.todayText}>Today</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.snapMeta}>
                        {expanded ? `${open.subjects.length} subject${open.subjects.length === 1 ? '' : 's'} recorded` : 'Tap to inspect attendance'}
                      </Text>
                    </View>
                  </View>
                  <Icon size={17} color="#64748B" />
                </TouchableOpacity>

                {expanded ? (
                  <View style={styles.list}>
                    {open.subjects.map((subject, index) => {
                      const pct = Math.max(0, Math.min(100, parseFloat(subject.attendance_percentage) || 0));
                      const accent = pct < 75 ? '#EF4444' : pct <= 80 ? '#F59E0B' : '#10B981';
                      return (
                        <View key={`${subject.subject_code}-${index}`} style={[styles.row, index > 0 && styles.rowDivider]}>
                          <View style={styles.rowTop}>
                            <View style={styles.names}>
                              <Text style={styles.code}>{subject.subject_code}</Text>
                              <Text style={styles.name} numberOfLines={2}>{subject.subject_name}</Text>
                            </View>
                            <Text style={[styles.pct, { color: accent }]}>{pct.toFixed(1)}%</Text>
                          </View>
                          <View style={styles.track}>
                            <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
                          </View>
                          <Text style={styles.meta}>
                            {subject.present} attended · {subject.classes_conducted} total
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerBlock: { gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 28, alignItems: 'center', gap: 6 },
  emptyIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  empty: { textAlign: 'center', fontSize: 12.5, fontWeight: '400', color: '#64748B', lineHeight: 18 },
  groupedCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', overflow: 'hidden' },
  cardDivider: { borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 },
  calBadge: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  headText: { flex: 1, minWidth: 0 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  date: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  todayBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: '#EFF6FF' },
  todayText: { fontSize: 10, fontWeight: '700', color: '#2563EB' },
  snapMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 6, backgroundColor: '#F8FAFC', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  row: { paddingVertical: 12, gap: 6 },
  rowDivider: { borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  names: { flex: 1, minWidth: 0 },
  code: { fontSize: 10, fontFamily: 'monospace', color: '#64748B', letterSpacing: 0.4, textTransform: 'uppercase' },
  name: { fontSize: 13, fontWeight: '600', color: '#0F172A', marginTop: 1, lineHeight: 18 },
  pct: { fontSize: 13.5, fontWeight: '700', marginTop: 2 },
  track: { width: '100%', height: 5, borderRadius: 3, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  meta: { fontSize: 10.5, color: '#64748B' },
});