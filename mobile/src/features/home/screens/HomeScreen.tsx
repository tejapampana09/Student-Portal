import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { parsePeriod } from '@/portal/period';
import { reload, useRecord } from '@/records/records';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { toneFor, ZipSubjectHero } from '@/shared/ui/ZipUI';
import { BookOpen, CalendarDays, ChevronRight, GraduationCap, MapPin, Sparkles } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { DAYS, findDay, SLOTS, todayName } from '@/features/timetable';
import { getHolidayForDate, getNextHoliday } from '@/features/calendar';
import { buildWrappedStats, WrappedStoryModal } from '@/features/wrapped';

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

function formatEyebrow(now: Date): string {
  try {
    return now.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).toUpperCase();
  } catch {
    return 'TODAY';
  }
}

export function HomeScreen() {
  const router = useRouter();
  const chrome = useChromePadding();
  const profile = useRecord('profile');
  const attendance = useRecord('attendance');
  const schedule = useRecord('schedule');
  const results = useRecord('results');
  const marks = useRecord('marks');
  const [wrappedOpen, setWrappedOpen] = useState(false);

  const now = new Date();
  const hour = now.getHours();
  const nowMinutes = hour * 60 + now.getMinutes();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = (profile.value?.studentName ?? 'Student').trim().split(/\s+/)[0] || 'Student';
  const today = todayName(now) ?? '';
  const todayHoliday = getHolidayForDate(now);
  const nextHoliday = getNextHoliday(now);

  const refreshing =
    (attendance.loading && !!attendance.value) ||
    (schedule.loading && !!schedule.value) ||
    (results.loading && !!results.value);

  const onRefresh = () => {
    void reload('attendance', 'schedule', 'results', 'profile');
  };

  const subjects = useMemo(() => attendance.value ?? [], [attendance.value]);
  const wrappedStats = useMemo(
    () => buildWrappedStats({
      attendance: attendance.value,
      marks: marks.value,
      results: results.value,
      profile: profile.value,
    }),
    [attendance.value, marks.value, results.value, profile.value]
  );
  const heroSubjects = useMemo(
    () =>
      subjects.map(row => {
        const conducted = Number(row.classes_conducted) || 0;
        const percent = parseFloat(row.attendance_percentage) || 0;
        const present = Number(row.present) || Math.round((percent * conducted) / 100);
        return {
          code: row.subject_code,
          name: row.subject_name,
          present,
          conducted,
          percent,
        };
      }),
    [subjects]
  );

  const watchList = useMemo(
    () =>
      [...subjects]
        .sort((a, b) => (parseFloat(a.attendance_percentage) || 0) - (parseFloat(b.attendance_percentage) || 0))
        .slice(0, 3),
    [subjects]
  );

  const timetable = schedule.value?.timetable ?? [];
  const nameMap = new Map((schedule.value?.subjects ?? []).map(subject => [subject.code, subject.name]));

  const todayList = today && !todayHoliday ? (findDay(timetable, today)?.subjects ?? []) : [];
  const todayPeriods = SLOTS.map((slot, index) => {
    const parsed = parsePeriod(todayList[index]);
    return {
      ...parsed,
      slot,
      title: nameMap.get(parsed.code) ?? parsed.code,
      time: parseSlotMinutes(slot),
    };
  }).filter(item => item.code);

  const firstUpcoming = todayPeriods.findIndex(item => item.time.end > nowMinutes);
  const upcoming = firstUpcoming >= 0 ? todayPeriods.slice(firstUpcoming, firstUpcoming + 3) : [];
  const hasTimetable = timetable.length > 0 && DAYS.includes(today as (typeof DAYS)[number]);

  return (
    <>
    <ScrollView
      contentContainerStyle={[styles.content, chrome]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
    >
      <Text style={styles.eyebrow}>{formatEyebrow(now)}</Text>
      <Text style={styles.greeting}>
        {greeting},{'\n'}
        {firstName}
        <Text style={styles.dotAccent}>.</Text>
      </Text>

      <ZipSubjectHero
        subjects={heroSubjects}
        intervalMs={1000}
        onPress={() => router.navigate('/attendance')}
      />

      <View style={styles.stats}>
        <TouchableOpacity style={styles.stat} activeOpacity={0.82} onPress={() => router.navigate('/marks')} accessibilityRole="button">
          <View style={styles.statIconBlue}>
            <GraduationCap size={19} color="#236AF0" />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>CGPA</Text>
            <Text style={styles.statValue}>{results.value?.cgpa || '—'}</Text>
          </View>
          <ChevronRight size={16} color="#8C9AB1" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.stat} activeOpacity={0.82} onPress={() => router.navigate('/timetable')} accessibilityRole="button">
          <View style={styles.statIconPurple}>
            <CalendarDays size={19} color="#7842CF" />
          </View>
          <View style={styles.statText}>
            <Text style={styles.statLabel}>{todayHoliday ? 'Holiday' : 'Classes today'}</Text>
            <Text style={styles.statValue}>{todayHoliday ? 'Off' : hasTimetable ? todayPeriods.length : schedule.value ? 0 : '—'}</Text>
          </View>
          <ChevronRight size={16} color="#8C9AB1" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={styles.wrappedCard}
        activeOpacity={0.85}
        onPress={() => setWrappedOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Open Semester Wrapped story"
      >
        <View style={styles.wrappedIcon}>
          <Sparkles size={20} color="#FDE68A" />
        </View>
        <View style={styles.wrappedText}>
          <Text style={styles.wrappedEyebrow}>STORY RECAP</Text>
          <Text style={styles.wrappedTitle}>Semester Wrapped</Text>
          <Text style={styles.wrappedSub} numberOfLines={1}>
            {wrappedStats.totalConducted > 0
              ? `${wrappedStats.estimatedHours} hrs survived · Tap to play & share`
              : 'Tap to preview your animated semester story'}
          </Text>
        </View>
        <View style={styles.wrappedPlay}>
          <Text style={styles.wrappedPlayText}>Play</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Today’s classes</Text>
        <TouchableOpacity style={styles.link} onPress={() => router.navigate('/timetable')} accessibilityRole="button">
          <Text style={styles.linkText}>Full week</Text>
          <ChevronRight size={15} color={UI.blue} />
        </TouchableOpacity>
      </View>

      {todayHoliday ? (
        <View style={styles.holidayCard}>
          <CalendarDays size={20} color="#D97706" />
          <View style={styles.holidayText}>
            <Text style={styles.holidayTitle}>{todayHoliday.title}</Text>
            <Text style={styles.holidaySub}>
              {todayHoliday.type === 'break'
                ? 'No classes · Class reminders paused'
                : 'Official holiday · No classes scheduled'}
            </Text>
          </View>
        </View>
      ) : !schedule.value ? (
        <View style={styles.blank}>
          <BookOpen size={20} color="#849ED3" />
          <Text style={styles.blankText}>{schedule.loading ? 'Loading timetable…' : 'Timetable has not synced yet.'}</Text>
        </View>
      ) : !todayPeriods.length ? (
        <View style={styles.blank}>
          <BookOpen size={20} color="#849ED3" />
          <Text style={styles.blankText}>
            No classes scheduled for {today || 'today'}.
            {nextHoliday ? ` Next holiday: ${nextHoliday.title} in ${nextHoliday.daysAway}d.` : ''}
          </Text>
        </View>
      ) : firstUpcoming === -1 ? (
        <View style={styles.blank}>
          <BookOpen size={20} color="#849ED3" />
          <Text style={styles.blankText}>Done for today. Enjoy your evening!</Text>
        </View>
      ) : (
        <View style={styles.slotsCard}>
          {upcoming.map((item, idx) => {
            const isNext = idx === 0;
            const ongoing = isNext && nowMinutes >= item.time.start && nowMinutes < item.time.end;
            const isFirst = idx === 0;
            const isLast = idx === upcoming.length - 1;
            return (
              <TouchableOpacity
                key={`${item.slot}-${idx}`}
                style={styles.slot}
                activeOpacity={0.78}
                onPress={() => router.navigate('/timetable')}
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
                  <Text style={styles.slotTitle} numberOfLines={2}>{item.title}</Text>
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
      )}

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Attendance watch</Text>
      </View>

      {watchList.length ? (
        <View style={styles.listCard}>
          {watchList.map((row, idx) => {
            const pct = parseFloat(row.attendance_percentage) || 0;
            const tone = toneFor(pct);
            return (
              <TouchableOpacity
                key={`${row.subject_code}-${idx}`}
                style={[styles.watchRow, idx < watchList.length - 1 && styles.slotBorder]}
                activeOpacity={0.78}
                onPress={() => router.navigate('/attendance')}
              >
                <Text style={styles.watchName} numberOfLines={1}>{row.subject_name}</Text>
                <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                  <Text style={[styles.badgeText, { color: tone.fg }]}>{Number(pct.toFixed(1))}%</Text>
                </View>
                <ChevronRight size={16} color="#8C9AB1" />
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <View style={styles.blank}>
          <BookOpen size={20} color="#849ED3" />
          <Text style={styles.blankText}>{attendance.loading ? 'Loading attendance…' : 'No attendance records yet.'}</Text>
        </View>
      )}

      {attendance.savedAt ? (
        <Text style={styles.fine}>Attendance · {describeAge(attendance.savedAt)}</Text>
      ) : null}
    </ScrollView>
    <WrappedStoryModal visible={wrappedOpen} stats={wrappedStats} onClose={() => setWrappedOpen(false)} />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, gap: 14 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: UI.blue, letterSpacing: 1.5, marginTop: 2 },
  greeting: { fontSize: 32, fontWeight: '800', color: UI.ink, letterSpacing: -1.1, lineHeight: 37, marginTop: -8, marginBottom: 4 },
  dotAccent: { color: UI.blue, fontSize: 32, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 11 },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingVertical: 14, paddingHorizontal: 12, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  statIconBlue: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#E5EFFF', alignItems: 'center', justifyContent: 'center' },
  statIconPurple: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#EFEAFE', alignItems: 'center', justifyContent: 'center' },
  statText: { flex: 1, minWidth: 0 },
  statLabel: { fontSize: 11, fontWeight: '600', color: UI.muted },
  statValue: { fontSize: 20, fontWeight: '800', color: UI.ink, marginTop: 1 },
  wrappedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1E1B4B', borderRadius: 20, borderWidth: 1, borderColor: 'rgba(129,140,248,0.45)', paddingVertical: 14, paddingHorizontal: 14, shadowColor: '#1E1B4B', shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  wrappedIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(253,230,138,0.16)', borderWidth: 1, borderColor: 'rgba(253,230,138,0.32)', alignItems: 'center', justifyContent: 'center' },
  wrappedText: { flex: 1, minWidth: 0, gap: 1 },
  wrappedEyebrow: { fontSize: 9.5, fontWeight: '700', color: '#93C5FD', letterSpacing: 1.2 },
  wrappedTitle: { fontSize: 15.5, fontWeight: '800', color: '#FFFFFF', lineHeight: 20 },
  wrappedSub: { fontSize: 11.5, fontWeight: '500', color: 'rgba(226,232,240,0.82)' },
  wrappedPlay: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, backgroundColor: '#FFFFFF' },
  wrappedPlayText: { fontSize: 12, fontWeight: '800', color: '#1E1B4B' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: -2 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: UI.ink, letterSpacing: -0.5 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  linkText: { fontSize: 12, fontWeight: '700', color: UI.blue },
  blank: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingVertical: 20, paddingHorizontal: 16 },
  blankText: { flex: 1, fontSize: 14, color: UI.muted, fontWeight: '500' },
  holidayCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FEF3C7', borderRadius: 19, borderWidth: 1, borderColor: '#FDE68A', paddingVertical: 16, paddingHorizontal: 16 },
  holidayText: { flex: 1, minWidth: 0, gap: 2 },
  holidayTitle: { fontSize: 14.5, fontWeight: '700', color: '#92400E' },
  holidaySub: { fontSize: 12, fontWeight: '500', color: '#D97706' },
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
  listCard: { backgroundColor: UI.surface, borderRadius: 19, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 16, shadowColor: '#193E73', shadowOpacity: 0.04, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  watchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 15 },
  watchName: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.ink },
  badge: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  fine: { fontSize: 11, color: UI.muted, textAlign: 'center', marginTop: 4 }
});
