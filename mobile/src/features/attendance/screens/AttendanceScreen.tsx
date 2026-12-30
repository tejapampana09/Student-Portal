import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { peek, reload, useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipOverallHero, ZipPageTitle, ZipSegments } from '@/shared/ui/ZipUI';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Calculator, RotateCcw } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI } from '@/shared/ui/theme';
import { setPreferences, usePreferences, type SortOrder } from '@/storage/preferences';
import { AttendanceCard } from '../components/AttendanceCard';
import { WhatIfDialog } from '../components/WhatIfDialog';
import { calculateAbsenceSimulation } from '../lib/simulation';
import { countTodayAttendance, toAttendanceShape, withClasses } from '../lib/subjects';
import type { SimulationDayStatus } from '../types';

type DayMap = Record<string, SimulationDayStatus>;
type Counts = Map<string, { p: number; a: number }>;

const NEXT_SORT: Record<SortOrder, SortOrder> = { default: 'asc', asc: 'desc', desc: 'default' };
const SORT_LABEL: Record<SortOrder, string> = { default: 'college order', asc: 'lowest first', desc: 'highest first' };
const ATT_SEGMENTS = [
  { value: 'attendance', label: 'Subjects' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'history', label: 'History' },
] as const;

function without(days: DayMap, date: string): DayMap {
  return Object.fromEntries(Object.entries(days).filter(([key]) => key !== date));
}

export function AttendanceScreen() {
  const router = useRouter();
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

  const summary = useMemo(() => {
    let conducted = 0;
    let present = 0;
    let below = 0;
    for (const row of rows) {
      const total = Number(row.subject.classes_conducted) || 0;
      const pct = parseFloat(row.subject.attendance_percentage) || 0;
      const att = Math.round((pct * total) / 100);
      conducted += total;
      present += att;
      if (total > 0 && pct < 75) below += 1;
    }
    return { conducted, percent: conducted ? (present * 100) / conducted : 0, below };
  }, [rows]);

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
    toast.success(`Added ${records.length} class${records.length === 1 ? '' : 'es'} from today.`);
  };

  const SortIcon = attendanceSort === 'asc' ? ArrowUpNarrowWide : ArrowDownWideNarrow;
  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(item, index) => `${item.subject.subject_code}-${index}`}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={attendance.loading && !!attendance.value} onRefresh={refresh} colors={[UI.blue]} />}
        ListHeaderComponent={(
          <View style={styles.top}>
            <ZipPageTitle
              title="Attendance"
              savedAt={attendance.savedAt}
              loading={attendance.loading}
              onReload={refresh}
              extra={
                <TouchableOpacity style={styles.sort} onPress={() => setPreferences({ attendanceSort: NEXT_SORT[attendanceSort] })} hitSlop={6} accessibilityLabel={`Sorted by ${SORT_LABEL[attendanceSort]}. Change order`}>
                  <SortIcon size={17} color={attendanceSort === 'default' ? UI.muted : UI.blue} />
                </TouchableOpacity>
              }
            />

            <ZipOverallHero percent={summary.percent} belowCount={summary.below} hasData={summary.conducted > 0} />

            <ZipSegments
              items={[...ATT_SEGMENTS]}
              active="attendance"
              onSelect={route => {
                if (route === 'hourly') router.navigate('/hourly');
                else if (route === 'history') router.navigate('/history');
              }}
            />

            <View style={styles.tools}>
              <TouchableOpacity style={[styles.tool, simulating && styles.toolActive]} onPress={() => setWhatIf(true)} accessibilityRole="button">
                <Calculator size={14} color={simulating ? '#FFF' : UI.blue} strokeWidth={2.3} />
                <Text style={[styles.toolText, simulating && styles.toolTextActive]}>What If?{selected ? ` (${selected})` : ''}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.tool, styles.toolActive]} onPress={calculateToday} disabled={calculating || !subjects.length} accessibilityRole="button">
                {calculating ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={[styles.toolText, styles.toolTextActive]}>Calculate Today</Text>}
              </TouchableOpacity>
              {selected || today ? <TouchableOpacity style={styles.reset} onPress={reset} accessibilityLabel="Reset projection"><RotateCcw size={15} color={UI.blue} strokeWidth={2.3} /></TouchableOpacity> : null}
            </View>

            {rows.length ? (
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>By subject</Text>
                <Text style={styles.sectionSub}>Target 75%</Text>
              </View>
            ) : null}

            <RecordNote empty={!subjects.length} loading={attendance.loading} error={attendance.error} emptyText="The college site has no attendance for you yet." onRetry={refresh} />
          </View>
        )}
        renderItem={({ item }) => <AttendanceCard subject={item.subject} changed={item.changed} />}
      />
      <WhatIfDialog visible={whatIf} onClose={() => setWhatIf(false)} dateStatusMap={days} summary={simulation} onToggleDate={toggleDay} onSetDateStatus={setDay} onRemoveDate={removeDay} onClear={reset} />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 12 },
  top: { gap: 14 },
  sort: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, justifyContent: 'center', alignItems: 'center' },
  tools: { flexDirection: 'row', gap: 9 },
  tool: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, height: 44, borderRadius: 14, borderWidth: 1, borderColor: UI.borderStrong, backgroundColor: UI.surface },
  toolActive: { backgroundColor: UI.blue, borderColor: UI.blue },
  toolText: { fontSize: 13, fontWeight: '700', color: UI.ink },
  toolTextActive: { color: '#FFFFFF' },
  reset: { width: 44, height: 44, borderRadius: 14, backgroundColor: UI.bgSoft, justifyContent: 'center', alignItems: 'center' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: UI.ink, letterSpacing: -0.5 },
  sectionSub: { fontSize: 12, fontWeight: '600', color: UI.muted },
});