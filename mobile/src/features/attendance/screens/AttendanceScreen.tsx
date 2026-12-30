import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { peek, reload, useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { SegmentTabs } from '@/shared/ui/SegmentTabs';
import { Text } from '@/shared/ui/Text';
import { ArrowDown, ArrowUp, ArrowUpDown, Calculator, History, RotateCcw, Sparkles } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { setPreferences, usePreferences, type SortOrder } from '@/storage/preferences';
import { AttendanceCard } from '../components/AttendanceCard';
import { WhatIfDialog } from '../components/WhatIfDialog';
import { calculateAbsenceSimulation } from '../lib/simulation';
import { countTodayAttendance, toAttendanceShape, withClasses } from '../lib/subjects';
import type { SimulationDayStatus } from '../types';

type DayMap = Record<string, SimulationDayStatus>;
type Counts = Map<string, { p: number; a: number }>;

const NEXT_SORT: Record<SortOrder, SortOrder> = { default: 'asc', asc: 'desc', desc: 'default' };
const SORT_LABEL: Record<SortOrder, string> = { default: 'Default', asc: 'Lowest first', desc: 'Highest first' };
const ATT_TABS = [
  { value: 'attendance', label: 'Subjects' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'history', label: 'History' },
] as const;

function without(days: DayMap, date: string): DayMap {
  return Object.fromEntries(Object.entries(days).filter(([key]) => key !== date));
}

export function AttendanceScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const attendance = useRecord('attendance');
  const schedule = useRecord('schedule');
  const { attendanceSort } = usePreferences();
  const [whatIf, setWhatIf] = useState(false);
  const [days, setDays] = useState<DayMap>({});
  const [prediction, setPrediction] = useState<{ source: unknown; counts: Counts } | null>(null);
  const [calculating, setCalculating] = useState(false);

  const subjects = useMemo(() => attendance.value ?? [], [attendance.value]);
  const shapes = useMemo(() => subjects.map(toAttendanceShape), [subjects]);
  const simulation = useMemo(() => calculateAbsenceSimulation(shapes, schedule.value?.timetable ?? [], days), [shapes, schedule.value, days]);
  const simulating = simulation.totalMissedClasses > 0 || simulation.totalAttendedClasses > 0;
  const today = prediction && prediction.source === attendance.value ? prediction.counts : null;
  const selected = Object.keys(days).length;

  const rows = useMemo(() => {
    const list = subjects.map((subject, index) => {
      const simulated = simulation.subjects[index];
      const counted = today?.get(subject.subject_code);
      const present = simulating ? simulated.attendedClasses : counted?.p ?? 0;
      const absent = simulating ? simulated.missedClasses : counted?.a ?? 0;
      const changed = present > 0 || absent > 0;
      return { subject: changed ? withClasses(subject, present, absent) : subject, changed };
    });
    if (attendanceSort === 'default') return list;
    const direction = attendanceSort === 'asc' ? 1 : -1;
    return list.sort((a, b) => direction * ((parseFloat(a.subject.attendance_percentage) || 0) - (parseFloat(b.subject.attendance_percentage) || 0)));
  }, [subjects, simulation, simulating, today, attendanceSort]);

  const setDay = useCallback((date: string, status: SimulationDayStatus) => setDays(current => ({ ...current, [date]: status })), []);
  const removeDay = useCallback((date: string) => setDays(current => without(current, date)), []);
  const toggleDay = useCallback((date: string) => setDays(current => {
    if (!current[date]) return { ...current, [date]: 'absent' };
    return current[date] === 'absent' ? { ...current, [date]: 'present' } : without(current, date);
  }), []);
  const reset = () => {
    setDays({});
    setPrediction(null);
  };
  const refresh = () => void reload('attendance', 'schedule');

  const calculateToday = async () => {
    setCalculating(true);
    const error = await reload('today');
    setCalculating(false);
    const records = peek('today') ?? [];
    if (error) {
      toast.error(error.message);
      return;
    }
    if (!records.length) {
      toast.info('No attendance has been marked for today yet.');
      return;
    }
    setDays({});
    setPrediction({ source: attendance.value, counts: countTodayAttendance(records, shapes) });
    toast.success(`Predicted today's changes from ${records.length} class${records.length === 1 ? '' : 'es'}.`);
  };

  const SortIcon = attendanceSort === 'asc' ? ArrowUp : attendanceSort === 'desc' ? ArrowDown : ArrowUpDown;

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, chrome]}
        refreshControl={<RefreshControl refreshing={attendance.loading && !!attendance.value} onRefresh={refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.title}>Attendance & Course Analytics</Text>
          <Text style={styles.subtitle}>{rows.length} enrolled subjects · 75% minimum threshold</Text>
        </View>

        <SegmentTabs
          items={ATT_TABS}
          active="attendance"
          onSelect={route => {
            if (route === 'hourly') router.navigate('/hourly');
            else if (route === 'history') router.navigate('/history');
          }}
        />

        <View style={styles.controls}>
          {selected || today ? (
            <TouchableOpacity style={styles.ghostBtn} onPress={reset} accessibilityRole="button">
              <RotateCcw size={14} color={UI.ink} />
              <Text style={styles.ghostText}>Reset</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity style={styles.calcBtn} onPress={calculateToday} disabled={calculating || !subjects.length} accessibilityRole="button">
            {calculating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Sparkles size={14} color="#FFFFFF" />
                <Text style={styles.calcText}>Calculate Today</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => setWhatIf(true)} accessibilityLabel="Simulate days">
            <Calculator size={16} color={simulating ? UI.blue : UI.ink} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => router.navigate('/history')} accessibilityLabel="Attendance History">
            <History size={16} color={UI.ink} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => setPreferences({ attendanceSort: NEXT_SORT[attendanceSort] })} accessibilityLabel={`Sort: ${SORT_LABEL[attendanceSort]}`}>
            <SortIcon size={16} color={attendanceSort === 'default' ? UI.ink : UI.blue} />
          </TouchableOpacity>
        </View>

        <RecordNote empty={!subjects.length} loading={attendance.loading} error={attendance.error} emptyText="No attendance records loaded yet." onRetry={refresh} />

        {rows.length ? (
          <View style={styles.groupedCard}>
            {rows.map((item, index) => (
              <View key={`${item.subject.subject_code}-${index}`} style={index < rows.length - 1 && styles.divider}>
                <AttendanceCard subject={item.subject} changed={item.changed} grouped />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <WhatIfDialog visible={whatIf} onClose={() => setWhatIf(false)} dateStatusMap={days} summary={simulation} onToggleDate={toggleDay} onSetDateStatus={setDay} onRemoveDate={removeDay} onClear={reset} />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 13 },
  headerBlock: { gap: 2 },
  title: { fontSize: 22, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5, lineHeight: 28 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  calcBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 15, borderRadius: 12, backgroundColor: '#2563EB', shadowColor: '#06B6D4', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  calcText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  ghostBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  ghostText: { fontSize: 12, fontWeight: '500', color: '#0F172A' },
  iconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  groupedCard: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
});