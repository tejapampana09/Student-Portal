import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { AttendanceCard, findMatchingSubject, toAttendanceShape } from '@/features/attendance';
import { parsePeriod } from '@/portal/period';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { ZipPageTitle } from '@/shared/ui/ZipUI';
import { MapPin } from '@/shared/ui/icons';
import { UI } from '@/shared/ui/theme';
import { ClassStatus } from '../components/ClassStatus';
import { DAYS, findDay, SLOTS, todayName } from '../lib/timetable';

type Selected = { code: string; name: string; venue: string; day: string; slot: string };

function parseSlotMinutes(slot: string): { start: number; end: number; label: string; period: string; endLabel: string } {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return (h < 8 ? h + 12 : h) * 60 + m;
  };
  const fmt = (min: number) => {
    const h24 = Math.floor(min / 60);
    const m = min % 60;
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
  };
  const [s, e] = slot.split('-').map(toMin);
  const [label, period] = fmt(s).split(' ');
  return { start: s, end: e, label, period, endLabel: fmt(e) };
}

export function TimetableScreen() {
  const schedule = useRecord('schedule');
  const { value: attendance } = useRecord('attendance');
  const [selected, setSelected] = useState<Selected | null>(null);
  const [pickedDay, setPickedDay] = useState('');
  const [viewMode, setViewMode] = useState<'timeline' | 'grid'>('timeline');
  const [openSubject, setOpenSubject] = useState<string | null>(null);
  const timetable = useMemo(() => schedule.value?.timetable ?? [], [schedule.value]);
  const subjectsList = useMemo(() => schedule.value?.subjects ?? [], [schedule.value]);
  const names = useMemo(() => new Map(subjectsList.map(subject => [subject.code, subject.name])), [subjectsList]);
  const now = new Date();
  const today = todayName(now);
  const activeDay = pickedDay || today || DAYS[0];
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const dayPeriods = useMemo(() => {
    const subjects = findDay(timetable, activeDay)?.subjects ?? [];
    return SLOTS.map((slot, index) => {
      const parsed = parsePeriod(subjects[index]);
      return { ...parsed, slot, name: names.get(parsed.code) ?? parsed.code, time: parseSlotMinutes(slot) };
    }).filter(p => p.code);
  }, [timetable, activeDay, names]);

  const firstUpcoming = activeDay === today ? dayPeriods.findIndex(p => p.time.end > nowMinutes) : -1;

  const record = useMemo(() => {
    if (!selected || !attendance) return null;
    const shapes = attendance.map(toAttendanceShape);
    const match = findMatchingSubject(selected.code, shapes) ?? findMatchingSubject(selected.name, shapes);
    return attendance.find(subject => subject.subject_code === match?.subject_code) ?? null;
  }, [selected, attendance]);

  return (
    <>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={schedule.loading && !!schedule.value} onRefresh={schedule.refresh} colors={[UI.blue]} />}>
        <ZipPageTitle title="Timetable" subtitle="This week · India time" loading={schedule.loading} onReload={schedule.refresh} />

        <View style={styles.segments}>
          {(['timeline', 'grid'] as const).map(mode => (
            <TouchableOpacity key={mode} style={[styles.segBtn, viewMode === mode && styles.segActive]} onPress={() => setViewMode(mode)} accessibilityRole="button">
              <Text style={[styles.segText, viewMode === mode && styles.segTextActive]}>{mode === 'timeline' ? 'Timeline' : 'Week grid'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <RecordNote empty={!timetable.length} loading={schedule.loading} error={schedule.error} emptyText="No timetable is available yet." onRetry={schedule.refresh} />

        {timetable.length ? (
          <>
            <ClassStatus timetable={timetable} names={names} />

            {viewMode === 'timeline' ? (
              <>
                <View style={styles.week}>
                  {DAYS.map(day => {
                    const active = day === activeDay;
                    return (
                      <TouchableOpacity key={day} style={[styles.dayChip, active && styles.dayChipActive]} onPress={() => setPickedDay(day)} accessibilityRole="button" accessibilityState={{ selected: active }}>
                        <Text style={[styles.dayChipSmall, active && styles.dayChipTextActive]}>{day.slice(0, 2)}</Text>
                        <Text style={[styles.dayChipMain, active && styles.dayChipTextActive]}>{day.slice(0, 3)}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>{activeDay}</Text>
                  <Text style={styles.sectionSub}>{dayPeriods.length} classes</Text>
                </View>

                {dayPeriods.length ? (
                  <View style={styles.slotsCard}>
                    {dayPeriods.map((item, idx) => {
                      const isNext = idx === firstUpcoming;
                      const ongoing = isNext && nowMinutes >= item.time.start && nowMinutes < item.time.end;
                      const isFirst = idx === 0;
                      const isLast = idx === dayPeriods.length - 1;
                      return (
                        <TouchableOpacity
                          key={`${item.slot}-${idx}`}
                          style={styles.slot}
                          activeOpacity={0.75}
                          onPress={() => setSelected({ code: item.code, name: item.name, venue: item.venue, day: activeDay, slot: item.slot })}
                        >
                          <View style={styles.hourCol}>
                            <Text style={[styles.hourText, isNext && styles.activeText]}>{item.time.label}</Text>
                            <Text style={[styles.periodText, isNext && styles.activeText]}>{item.time.period}</Text>
                          </View>

                          <View style={styles.trackCol}>
                            <View style={[styles.trackLine, isFirst && styles.trackTopHide, isLast && styles.trackBottomHide]} />
                            <View style={[styles.dot, isNext && styles.dotActive]} />
                          </View>

                          <View style={[styles.slotBody, !isLast && styles.slotBorder]}>
                            <View style={styles.metaRow}>
                              <Text style={[styles.metaCode, isNext && styles.activeText]}>{item.code}</Text>
                              {isNext ? <Text style={styles.nowBadge}>{ongoing ? 'NOW' : 'NEXT'}</Text> : null}
                            </View>
                            <Text style={styles.slotTitle}>{item.name}</Text>
                            <View style={styles.venueRow}>
                              {item.venue ? (
                                <>
                                  <MapPin size={13} color={UI.muted} />
                                  <Text style={styles.venueText}>{item.venue} · </Text>
                                </>
                              ) : null}
                              <Text style={styles.venueText}>Ends {item.time.endLabel}</Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>No classes scheduled for {activeDay}.</Text>
                  </View>
                )}
              </>
            ) : (
              <View style={styles.grid}>
                <View style={styles.daysCol}>
                  <View style={[styles.head, styles.dayHead]}><Text style={styles.headText}>Day</Text></View>
                  {DAYS.map(day => <View key={day} style={[styles.day, day === today && styles.today]}><Text style={[styles.dayText, day === today && styles.todayText]}>{day.slice(0, 3)}</Text></View>)}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View>
                    <View style={styles.row}>{SLOTS.map(slot => <View key={slot} style={styles.head}><Text style={styles.headText}>{slot}</Text></View>)}</View>
                    {DAYS.map(day => {
                      const subjects = findDay(timetable, day)?.subjects ?? [];
                      return (
                        <View key={day} style={styles.row}>
                          {SLOTS.map((slot, index) => {
                            const { code, venue } = parsePeriod(subjects[index]);
                            const name = names.get(code) ?? '';
                            return (
                              <TouchableOpacity key={slot} style={[styles.cell, !code && styles.cellEmpty, day === today && styles.cellToday]} disabled={!code} onPress={() => setSelected({ code, name: name || code, venue, day, slot })}>
                                <Text style={[styles.code, !code && styles.codeEmpty]}>{code || '-'}</Text>
                                {name ? <Text style={styles.name} numberOfLines={2}>{name}</Text> : null}
                                {venue ? <Text style={styles.venue} numberOfLines={1}>{venue}</Text> : null}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            )}
          </>
        ) : null}

        {subjectsList.length ? (
          <>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>Registered subjects</Text>
              <Text style={styles.sectionSub}>{subjectsList.length} courses</Text>
            </View>
            <View style={styles.slotsCard}>
              {subjectsList.map((course, idx) => {
                const expanded = openSubject === course.code;
                const detail = [course.code, course.faculty, course.classrooms].filter(Boolean).join(' · ');
                return (
                  <View key={`${course.code}-${idx}`} style={idx < subjectsList.length - 1 && styles.slotBorder}>
                    <TouchableOpacity style={styles.courseRow} activeOpacity={0.75} onPress={() => setOpenSubject(expanded ? null : course.code)} accessibilityRole="button" accessibilityState={{ expanded }}>
                      <Text style={styles.courseName} numberOfLines={expanded ? 3 : 2}>{course.name}</Text>
                      <Text style={styles.courseCredit}>{course.credit || '—'} cr</Text>
                      <Text style={styles.coursePlus}>{expanded ? '−' : '+'}</Text>
                    </TouchableOpacity>
                    {expanded && detail ? <Text style={styles.courseDetail}>{detail}</Text> : null}
                  </View>
                );
              })}
            </View>
          </>
        ) : null}
      </ScrollView>

      <BottomSheet visible={!!selected} onClose={() => setSelected(null)}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{selected?.name}</Text>
          <Text style={styles.sheetMeta}>{[selected?.code, selected?.day, selected?.slot, selected?.venue].filter(Boolean).join(' · ')}</Text>
          {record ? <AttendanceCard key={record.subject_code} subject={record} /> : <Text style={styles.sheetMeta}>No attendance record was found for this subject.</Text>}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  segments: { flexDirection: 'row', backgroundColor: UI.bgTint, padding: 4, borderRadius: 16, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  segActive: { backgroundColor: UI.surface, shadowColor: '#113579', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  segText: { fontSize: 13, fontWeight: '600', color: '#54678B' },
  segTextActive: { color: UI.blue, fontWeight: '700' },
  week: { flexDirection: 'row', backgroundColor: UI.bgTint, padding: 4, borderRadius: 16, gap: 4 },
  dayChip: { flex: 1, paddingVertical: 10, borderRadius: 13, alignItems: 'center', gap: 2 },
  dayChipActive: { backgroundColor: UI.blue },
  dayChipSmall: { fontSize: 10, fontWeight: '600', color: '#54678B' },
  dayChipMain: { fontSize: 13, fontWeight: '800', color: '#54678B' },
  dayChipTextActive: { color: '#FFFFFF' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: UI.ink, letterSpacing: -0.4 },
  sectionSub: { fontSize: 12, fontWeight: '600', color: UI.muted },
  slotsCard: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  slot: { flexDirection: 'row', gap: 12 },
  hourCol: { width: 48, paddingTop: 17, alignItems: 'flex-end' },
  hourText: { fontSize: 14, fontWeight: '700', color: UI.ink },
  periodText: { fontSize: 10, fontWeight: '600', color: UI.muted },
  activeText: { color: UI.blue },
  trackCol: { width: 14, alignItems: 'center', position: 'relative' },
  trackLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: UI.border },
  trackTopHide: { top: 24 },
  trackBottomHide: { bottom: '68%' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#C2D0E6', marginTop: 21, borderWidth: 2, borderColor: '#FFFFFF' },
  dotActive: { width: 12, height: 12, borderRadius: 6, backgroundColor: UI.blue, marginTop: 20, borderWidth: 3, borderColor: '#E2ECFF' },
  slotBody: { flex: 1, paddingVertical: 15, gap: 4 },
  slotBorder: { borderBottomWidth: 1, borderBottomColor: UI.border },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaCode: { fontSize: 11, fontWeight: '700', color: UI.muted, letterSpacing: 0.2 },
  nowBadge: { fontSize: 9, fontWeight: '800', color: UI.blue, backgroundColor: UI.bgSoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden', letterSpacing: 0.8 },
  slotTitle: { fontSize: 14, fontWeight: '700', color: UI.ink },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  venueText: { fontSize: 12, color: UI.muted, fontWeight: '500' },
  emptyCard: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, padding: 22, alignItems: 'center' },
  emptyText: { fontSize: 13, fontWeight: '600', color: UI.muted },
  grid: { flexDirection: 'row', borderRadius: 19, overflow: 'hidden', borderWidth: 1, borderColor: UI.borderStrong, backgroundColor: UI.surface },
  daysCol: { width: 48 },
  row: { flexDirection: 'row' },
  head: { height: 32, width: 104, justifyContent: 'center', alignItems: 'center', backgroundColor: UI.navyDark },
  dayHead: { width: 48 },
  headText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  day: { height: 78, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 1, borderColor: UI.border, backgroundColor: UI.surface },
  today: { backgroundColor: UI.blue },
  dayText: { fontSize: 11, fontWeight: '800', color: UI.ink },
  todayText: { color: '#FFFFFF' },
  cell: { width: 104, height: 78, padding: 7, borderRightWidth: 1, borderBottomWidth: 1, borderColor: UI.border, backgroundColor: UI.surface },
  cellEmpty: { backgroundColor: UI.surfaceAlt },
  cellToday: { backgroundColor: UI.surfaceMuted },
  code: { fontSize: 10, fontWeight: '800', color: UI.blue },
  codeEmpty: { color: UI.subtle },
  name: { fontSize: 9, color: UI.ink, marginTop: 2, fontWeight: '600', lineHeight: 12 },
  venue: { fontSize: 9, fontWeight: '700', color: UI.blue, marginTop: 'auto', backgroundColor: UI.bgSoft, paddingVertical: 2, textAlign: 'center', borderRadius: 6, overflow: 'hidden' },
  courseRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15 },
  courseName: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.ink },
  courseCredit: { fontSize: 12, fontWeight: '800', color: UI.blue },
  coursePlus: { fontSize: 17, fontWeight: '600', color: UI.blue, width: 16, textAlign: 'center' },
  courseDetail: { fontSize: 12, fontWeight: '500', color: UI.muted, paddingBottom: 14, lineHeight: 18 },
  sheet: { padding: 20, gap: 10 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: UI.ink },
  sheetMeta: { fontSize: 12, fontWeight: '600', color: UI.muted }
});