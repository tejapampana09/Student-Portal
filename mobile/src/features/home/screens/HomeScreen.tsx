import { useCallback, useMemo, useState } from 'react';
import { AppState, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop, SvgXml } from 'react-native-svg';
import { parsePeriod } from '@/portal/period';
import { reload, useRecord } from '@/records/records';
import { describeAge } from '@/shared/lib/dates';
import { createStyles } from '@/shared/lib/scale';
import { Text } from '@/shared/ui/Text';
import { ArrowRight, CalendarDays, Check, ChevronRight, MapPin, Play, Search, Sparkles } from '@/shared/ui/icons';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { SLOTS } from '@/features/timetable';
import { getHolidayForDate, getNextHoliday } from '@/features/calendar';
import { MessPreview } from '@/features/mess';
import { GmailPreview, UpcomingDuesCard } from '@/features/google';
import { buildWrappedStats, WrappedStoryModal } from '@/features/wrapped';
import { GlobalSearchModal } from '../components/GlobalSearchModal';
import { campusArt } from '../../../../../src/shared/campus/art';
import { attendanceSummary, homeDay } from '../../../../../src/shared/campus/home';
import { clock } from '../../../../../src/shared/campus/time';

function useCampusNow() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      timer = setTimeout(refresh, 60_000 - time % 60_000);
    };
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
      else clearTimeout(timer);
    });
    return () => { subscription.remove(); clearTimeout(timer); };
  }, []));
  return now;
}

function DayCard({ today, title }: { today: ReturnType<typeof homeDay>; title: string }) {
  const router = useRouter();
  const { label, next, holiday, detail } = today;
  return (
    <TouchableOpacity accessibilityRole="button" activeOpacity={0.9}
      onPress={() => router.navigate(holiday ? '/calendar' : '/timetable')} style={styles.hero}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="sky" x1="0%" y1="100%" x2="100%" y2="0%">
              <Stop offset="0" stopColor="#142967" />
              <Stop offset="0.58" stopColor="#244BC3" />
              <Stop offset="1" stopColor="#4587F6" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#sky)" />
        </Svg>
        <View style={styles.art}><SvgXml xml={campusArt} width="100%" height="100%" /></View>
      </View>
      <View style={styles.heroBody}>
        <View style={styles.line}>
          <View style={[styles.indicator, next?.live && styles.live]} />
          <Text style={styles.kicker}>{label.toUpperCase()}</Text>
        </View>
        <Text style={styles.title} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8}>{title}</Text>
        <Text style={styles.detail}>{next?.time ?? detail}</Text>
        {!!next?.venue && (
          <View style={styles.line}>
            <MapPin size={13} color="#DBEBFF" />
            <Text style={styles.detail} numberOfLines={2}>{next.venue}</Text>
          </View>
        )}
        <View style={styles.action}>
          <Text style={styles.actionText}>{holiday ? 'View calendar' : 'Full timetable'}</Text>
          <ArrowRight size={14} color="#FFF" />
        </View>
      </View>
    </TouchableOpacity>
  );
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
  const [searchOpen, setSearchOpen] = useState(false);
  const now = useCampusNow();
  const today = homeDay(now, schedule.value?.timetable ?? [], SLOTS, parsePeriod, getHolidayForDate);
  const { next, periods } = today;
  const nextHoliday = getNextHoliday(today.calendarDate);
  const nameMap = new Map((schedule.value?.subjects ?? []).map(subject => [subject.code, subject.name]));
  const nameFor = (code: string) => nameMap.get(code) || code;
  const first = profile.value?.studentName?.trim().split(/\s+/)[0] || 'Student';
  const firstName = first[0].toUpperCase() + first.slice(1).toLowerCase();
  const refreshing = [attendance, schedule, results, profile, marks].some(record => record.loading && !!record.value);
  const onRefresh = () => void reload('attendance', 'schedule', 'results', 'profile', 'marks');
  const { average, watch } = useMemo(() => attendanceSummary(attendance.value ?? []), [attendance.value]);
  const stats = [
    { title: 'Attendance', value: average, route: '/attendance' },
    { title: 'CGPA', value: results.value?.cgpa || '—', route: '/marks' },
    { title: 'Classes today', value: today.available ? periods.length : '—', route: '/timetable' },
  ] as const;
  const wrappedStats = useMemo(() => buildWrappedStats({
    attendance: attendance.value, marks: marks.value, results: results.value, profile: profile.value,
  }), [attendance.value, marks.value, results.value, profile.value]);

  return (
    <>
      <ScrollView contentContainerStyle={[styles.content, chrome]} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}>
        <View>
          <Text style={styles.date}>{today.day.toUpperCase()}  ·  {today.date.toUpperCase()}</Text>
          <Text accessibilityRole="header" numberOfLines={2} style={styles.greeting}>
            {today.greeting}, {firstName}<Text style={styles.period}>.</Text>
          </Text>
        </View>
        <TouchableOpacity
          style={styles.searchTrigger}
          activeOpacity={0.82}
          onPress={() => setSearchOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Search PYQs, docs, mails, rooms, mess"
        >
          <Search size={16} color={UI.muted} />
          <Text style={styles.searchPlaceholder} numberOfLines={1}>
            Search PYQs, docs, mails, rooms…
          </Text>
        </TouchableOpacity>
        <DayCard today={today} title={next ? nameFor(next.code) : today.title} />

        <View style={[styles.panel, styles.stats]}>
          {stats.map(({ title, value, route }, i) => (
            <TouchableOpacity key={title} style={[styles.stat, i > 0 && styles.divide]} activeOpacity={0.75}
              onPress={() => router.navigate(route)} accessibilityRole="button" accessibilityLabel={`${title}, ${value}`}>
              <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
              <Text style={styles.caption} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <MessPreview />

        {periods.length > 0 && (
          <View style={[styles.panel, styles.section]}>
            <TouchableOpacity style={styles.heading} onPress={() => router.navigate('/timetable')} accessibilityRole="button">
              <Text style={styles.headingText}>Today’s classes</Text>
              <Text style={styles.link}>Full week</Text>
            </TouchableOpacity>
            {periods.map((item, index) => (
              <TouchableOpacity key={item.slot} style={styles.session} accessibilityRole="button"
                activeOpacity={0.75} onPress={() => router.navigate('/timetable')}>
                <Text style={[styles.hour, next === item && styles.link]}>{clock(item.start)}</Text>
                <View style={styles.rail}>
                  {index > 0 && <View style={styles.railTop} />}
                  {index < periods.length - 1 && <View style={styles.railBottom} />}
                  <View style={[styles.node, item.done && styles.completed, next === item && styles.selected]}>
                    {item.done && <Check size={10} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                </View>
                <View style={styles.grow}>
                  <Text numberOfLines={2} style={[styles.name, item.done && styles.muted]}>{nameFor(item.code)}</Text>
                  <Text style={styles.caption}>{[item.venue, `Ends ${clock(item.end)}`].filter(Boolean).join('  ·  ')}</Text>
                </View>
                {next === item && <Text style={styles.tag}>{item.live ? 'NOW' : 'NEXT'}</Text>}
              </TouchableOpacity>
            ))}
          </View>
        )}

        <UpcomingDuesCard subjects={schedule.value?.subjects} attendance={attendance.value} now={now} />

        <GmailPreview />

        <TouchableOpacity style={[styles.panel, styles.section]} activeOpacity={0.8}
          onPress={() => router.navigate('/attendance')} accessibilityRole="button">
          <View style={styles.heading}>
            <Text style={styles.headingText}>Attendance watch</Text>
            <Text style={styles.link}>View all</Text>
          </View>
          {watch.length ? watch.map(({ name, code, percent }) => (
            <View key={code} style={styles.subject}>
              <View style={styles.line}>
                <Text numberOfLines={1} style={[styles.name, styles.grow]}>{name}</Text>
                <Text style={[styles.percentage, percent < 75 && styles.warning]}>{Number(percent.toFixed(1))}%</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.bar, percent < 75 && styles.low, { width: `${Math.max(0, Math.min(100, percent))}%` }]} />
              </View>
            </View>
          )) : <Text style={styles.caption}>{attendance.loading ? 'Loading attendance…' : 'No attendance records yet.'}</Text>}
          {!!attendance.savedAt && <Text style={styles.updated}>{describeAge(attendance.savedAt)}</Text>}
        </TouchableOpacity>
        {nextHoliday && (
          <TouchableOpacity style={styles.row} onPress={() => router.navigate('/calendar')} accessibilityRole="button">
            <View style={styles.icon}><CalendarDays size={19} color={UI.blue} /></View>
            <View style={styles.grow}>
              <Text style={styles.caption}>Next holiday · {nextHoliday.daysAway === 1 ? 'Tomorrow' : `In ${nextHoliday.daysAway} days`}</Text>
              <Text style={styles.name}>{nextHoliday.title}</Text>
            </View>
            <ChevronRight color={UI.subtle} size={17} />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.row} onPress={() => setWrappedOpen(true)} accessibilityRole="button"
          accessibilityLabel="Open Semester Wrapped story">
          <View style={[styles.icon, styles.purple]}><Sparkles size={19} color="#9A73EA" /></View>
          <View style={styles.grow}>
            <Text style={styles.name}>Semester Wrapped</Text>
            <Text style={styles.caption}>Play and share your semester story</Text>
          </View>
          <Play size={17} color="#9A73EA" />
        </TouchableOpacity>
      </ScrollView>
      <WrappedStoryModal visible={wrappedOpen} stats={wrappedStats} onClose={() => setWrappedOpen(false)} />
      <GlobalSearchModal visible={searchOpen} onClose={() => setSearchOpen(false)} schedule={schedule.value} />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 14 },
  date: { fontSize: 11, letterSpacing: 1.25, color: UI.muted, fontWeight: '600' },
  greeting: { color: UI.ink, fontSize: 25, fontWeight: '700', lineHeight: 33, letterSpacing: -0.85 },
  period: { color: UI.blue, fontWeight: '700' },
  searchTrigger: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 15, paddingHorizontal: 13, height: 42 },
  searchPlaceholder: { flex: 1, fontSize: 13, color: UI.muted, fontWeight: '500' },
  hero: { backgroundColor: '#1F43AD', borderRadius: 24, overflow: 'hidden', justifyContent: 'center', minHeight: 172 },
  art: { position: 'absolute', right: 0, bottom: 0, width: '49%', maxWidth: 255, aspectRatio: 260 / 210 },
  heroBody: { width: '64%', paddingLeft: 19, paddingVertical: 18, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  indicator: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#A7DAFF' },
  live: { backgroundColor: '#67F1CC' },
  kicker: { color: '#DAE9FF', letterSpacing: 1.2, fontWeight: '600', fontSize: 10.5 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: -0.6, lineHeight: 27, marginTop: 3 },
  detail: { color: '#E4EFFF', fontWeight: '500', fontSize: 12, flexShrink: 1 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  panel: { backgroundColor: UI.surface, borderColor: UI.border, borderWidth: 1, borderRadius: 19 },
  stats: { flexDirection: 'row', paddingVertical: 13 },
  stat: { flex: 1, minHeight: 45, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  divide: { borderLeftColor: UI.border, borderLeftWidth: 1 },
  value: { color: UI.ink, fontSize: 21, fontWeight: '700', letterSpacing: -0.6, lineHeight: 27 },
  caption: { color: UI.muted, fontSize: 11.5, fontWeight: '500' },
  grow: { flex: 1, minWidth: 0 },
  section: { padding: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  headingText: { color: UI.ink, fontSize: 16, fontWeight: '700', letterSpacing: -0.4, flexShrink: 1 },
  link: { fontWeight: '600', fontSize: 12, color: UI.blue },
  session: { flexDirection: 'row', gap: 10, paddingTop: 14, paddingBottom: 5 },
  hour: { width: 67, textAlign: 'right', fontWeight: '500', color: UI.muted, fontSize: 12, lineHeight: 20 },
  rail: { width: 14, alignItems: 'center' },
  railTop: { position: 'absolute', top: -19, height: 30, backgroundColor: UI.border, width: 2 },
  railBottom: { position: 'absolute', top: 9, bottom: 0, backgroundColor: UI.border, width: 2 },
  node: { marginTop: 4, backgroundColor: UI.borderStrong, borderRadius: 7, width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  completed: { backgroundColor: '#219580' },
  selected: { backgroundColor: UI.blue, borderWidth: 2, borderColor: '#B7D7FD' },
  muted: { color: UI.muted },
  name: { fontSize: 13.5, lineHeight: 20, color: UI.ink, fontWeight: '600', letterSpacing: -0.25 },
  tag: { color: UI.blue, fontWeight: '700', fontSize: 10, lineHeight: 20 },
  subject: { marginTop: 10, gap: 6 },
  percentage: { color: UI.blue, fontWeight: '600', fontSize: 12.5 },
  warning: { color: UI.bad },
  track: { height: 5, borderRadius: 3, backgroundColor: UI.surfaceAlt },
  bar: { height: 5, borderRadius: 3, backgroundColor: '#4A82EF' },
  low: { backgroundColor: '#F47960' },
  updated: { fontSize: 11, color: UI.muted, marginTop: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 5, paddingVertical: 5 },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: UI.bgSoft, alignItems: 'center', justifyContent: 'center' },
  purple: { backgroundColor: UI.purpleBg },
});
