import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, TouchableOpacity, View } from 'react-native';
import { AttendanceCard, findMatchingSubject, toAttendanceShape } from '@/features/attendance';
import { getHolidayForDate, weekDateForDayIndex } from '@/features/calendar';
import { session } from '@/portal/client';
import { parsePeriod } from '@/portal/period';
import { useRecord } from '@/records/records';
import { createStyles } from '@/shared/lib/scale';
import { useStore } from '@/shared/lib/store';
import { BottomSheet } from '@/shared/ui/BottomSheet';
import { RecordNote } from '@/shared/ui/RecordNote';
import { Text } from '@/shared/ui/Text';
import { AlarmClock, AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, MapPin, Users } from '@/shared/ui/icons';
import { toast } from '@/shared/ui/toast';
import { UI, useChromePadding } from '@/shared/ui/theme';
import { setAndroidAlarm } from '@/shared/lib/quickTools';
import { usePreferences } from '@/storage/preferences';
import { FriendsCompareModal } from '../components/FriendsCompareModal';
import { planTomorrowAlarm } from '../lib/smartAlarm';
import { DAYS, findDay, SLOTS, todayName } from '../lib/timetable';
import { dismissTimetableChanges, getSavedTimetableChanges, type TimetableChange } from '@/records/timetableAlerts';

type Selected = { code: string; name: string; venue: string; day: string; slot: string };

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h < 8 ? h + 12 : h) * 60 + m;
}

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function TimetableScreen() {
  const chrome = useChromePadding();
  const { account } = useStore(session.state);
  const profile = useRecord('profile');
  const schedule = useRecord('schedule');
  const { value: attendance } = useRecord('attendance');
  const { alarmLeadMinutes } = usePreferences();
  const [selected, setSelected] = useState<Selected | null>(null);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [changes, setChanges] = useState<TimetableChange[]>(() => getSavedTimetableChanges(account));

  useEffect(() => {
    const id = setTimeout(() => {
      setChanges(getSavedTimetableChanges(account));
    }, 0);
    return () => clearTimeout(id);
  }, [account, schedule.savedAt]);

  const now = new Date(nowMs);
  const todayJs = now.getDay();
  const isWeekend = todayJs === 0 || todayJs === 6;
  const defaultDayIdx = todayJs >= 1 && todayJs <= 5 ? todayJs - 1 : 0;
  const [selectedDayIdx, setSelectedDayIdx] = useState(defaultDayIdx);

  const selectedDay = DAYS[selectedDayIdx];
  const currentDay = todayName(now) ?? '';
  const minsNow = now.getHours() * 60 + now.getMinutes();
  const todayHoliday = getHolidayForDate(now);
  const selectedHoliday = getHolidayForDate(weekDateForDayIndex(now, selectedDayIdx));
  const alarmPlan = planTomorrowAlarm(schedule.value, alarmLeadMinutes, now);

  const syncTomorrowAlarm = async () => {
    if (!alarmPlan.needed || alarmPlan.hour === undefined || alarmPlan.minute === undefined) {
      toast.info(alarmPlan.reason);
      return;
    }
    try {
      await setAndroidAlarm({
        hour: alarmPlan.hour,
        minute: alarmPlan.minute,
        message: `SRMAP ${alarmPlan.firstClassName ?? 'Class'} (${alarmPlan.firstClassTime ?? ''})`,
      });
      toast.success(`Clock opened for ${alarmPlan.alarmLabel}!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open Android Clock.');
    }
  };

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const timetable = schedule.value?.timetable ?? [];
  const nameMap = new Map((schedule.value?.subjects ?? []).map(subject => [subject.code, subject.name]));

  // Live ongoing class for today (suppressed on weekends and official holidays/breaks)
  const todayRow = !isWeekend && !todayHoliday && currentDay ? findDay(timetable, currentDay) : undefined;
  let ongoing: { code: string; name: string; venue: string; endsAt: number } | null = null;
  if (todayRow) {
    for (let i = 0; i < SLOTS.length; i += 1) {
      const [startStr, endStr] = SLOTS[i].split('-');
      const start = toMinutes(startStr);
      const end = toMinutes(endStr);
      if (minsNow >= start && minsNow < end) {
        const parsed = parsePeriod(todayRow.subjects[i]);
        if (parsed.code) {
          ongoing = { code: parsed.code, name: nameMap.get(parsed.code) ?? parsed.code, venue: parsed.venue, endsAt: end };
        }
        break;
      }
    }
  }
  const countdown = ongoing ? (ongoing.endsAt - minsNow) * 60 - now.getSeconds() : null;

  const dayData = findDay(timetable, selectedDay);
  const slots = SLOTS.map((timeSlot, idx) => {
    const { code, venue } = parsePeriod(dayData?.subjects[idx]);
    const [startStr, endStr] = timeSlot.split('-');
    const start = toMinutes(startStr);
    const end = toMinutes(endStr);
    const isNow = selectedDay === currentDay && !isWeekend && !todayHoliday && minsNow >= start && minsNow < end;
    const isPast = selectedDay === currentDay && !isWeekend && !todayHoliday && minsNow >= end;
    return { timeSlot, startStr, endStr, code, venue, name: code ? (nameMap.get(code) ?? code) : '', isNow, isPast, idx };
  });

  const record = selected && attendance
    ? (() => {
        const shapes = attendance.map(toAttendanceShape);
        const match = findMatchingSubject(selected.code, shapes) ?? findMatchingSubject(selected.name, shapes);
        return attendance.find(subject => subject.subject_code === match?.subject_code) ?? null;
      })()
    : null;

  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.content, chrome]}
        refreshControl={<RefreshControl refreshing={schedule.loading && !!schedule.value} onRefresh={schedule.refresh} colors={[UI.blue]} progressViewOffset={chrome.paddingTop - 10} />}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerBlock}>
            <Text style={styles.title}>Academic Timetable</Text>
            <Text style={styles.subtitle}>
              {todayHoliday
                ? `Holiday · ${todayHoliday.title}`
                : isWeekend
                  ? 'Weekend — no classes'
                  : `Today is ${currentDay}`}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.friendsBtn}
            activeOpacity={0.8}
            onPress={() => setFriendsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Compare free slots with friends via QR"
          >
            <Users size={14} color="#2563EB" />
            <Text style={styles.friendsBtnText}>Friends QR</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.alarmCard, !alarmPlan.needed && styles.alarmCardIdle]}
          activeOpacity={0.82}
          onPress={() => void syncTomorrowAlarm()}
          accessibilityRole="button"
        >
          <View style={[styles.alarmIcon, !alarmPlan.needed && styles.alarmIconIdle]}>
            <AlarmClock size={17} color={alarmPlan.needed ? '#2563EB' : '#059669'} />
          </View>
          <View style={styles.alarmBody}>
            <Text style={styles.alarmTitle}>
              {alarmPlan.needed ? `Tomorrow · Set alarm for ${alarmPlan.alarmLabel}` : `Tomorrow (${alarmPlan.dayLabel})`}
            </Text>
            <Text style={styles.alarmSub} numberOfLines={2}>{alarmPlan.reason}</Text>
          </View>
          {alarmPlan.needed ? (
            <View style={styles.alarmPill}>
              <Text style={styles.alarmPillText}>Sync</Text>
            </View>
          ) : null}
        </TouchableOpacity>

        {changes.length > 0 ? (
          <View style={styles.diffCard}>
            <View style={styles.diffHead}>
              <AlertTriangle size={16} color="#B45309" />
              <Text style={styles.diffTitle}>
                Timetable changed ({changes.length})
              </Text>
              <TouchableOpacity
                onPress={() => {
                  dismissTimetableChanges(account);
                  setChanges([]);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Dismiss timetable changes"
              >
                <Text style={styles.diffDismiss}>Dismiss</Text>
              </TouchableOpacity>
            </View>
            {changes.slice(0, 4).map(item => (
              <Text key={item.id} style={styles.diffLine}>• {item.summary}</Text>
            ))}
          </View>
        ) : null}

        <RecordNote empty={!timetable.length} loading={schedule.loading} error={schedule.error} emptyText="No timetable is available yet." onRetry={schedule.refresh} />

        {timetable.length ? (
          <>
            {/* Live Now banner */}
            {ongoing ? (
              <View style={styles.liveCard}>
                <View style={styles.liveLeft}>
                  <View style={styles.liveDot} />
                  <View style={styles.liveText}>
                    <Text style={styles.liveLabel}>Live Now</Text>
                    <Text style={styles.liveTitle} numberOfLines={1}>{ongoing.name}</Text>
                    {ongoing.venue ? (
                      <View style={styles.venueRow}>
                        <MapPin size={12} color="#64748B" />
                        <Text style={styles.venueText}>{ongoing.venue}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                {countdown !== null ? (
                  <View style={styles.countdownBadge}>
                    <Text style={styles.countdownText}>{formatCountdown(countdown)}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Day switcher strip (< Mon Tue Wed Thu Fri >) */}
            <View style={styles.dayBar}>
              <TouchableOpacity
                style={[styles.chevronBtn, selectedDayIdx === 0 && styles.disabled]}
                disabled={selectedDayIdx === 0}
                onPress={() => setSelectedDayIdx(i => Math.max(0, i - 1))}
                accessibilityLabel="Previous day"
              >
                <ChevronLeft size={16} color="#64748B" />
              </TouchableOpacity>

              <View style={styles.dayTray}>
                {DAY_LABELS.map((label, i) => {
                  const isToday = i === defaultDayIdx && !isWeekend;
                  const isSelected = i === selectedDayIdx;
                  const dayHoliday = getHolidayForDate(weekDateForDayIndex(now, i));
                  return (
                    <TouchableOpacity
                      key={label}
                      style={[styles.dayPill, isSelected && styles.dayPillActive]}
                      activeOpacity={0.8}
                      onPress={() => setSelectedDayIdx(i)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text style={[styles.dayPillText, isSelected && styles.dayPillTextActive]}>{label}</Text>
                      {isToday || dayHoliday ? (
                        <View style={[styles.todayDot, dayHoliday && !isSelected && { backgroundColor: '#D97706' }]} />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.chevronBtn, selectedDayIdx === DAYS.length - 1 && styles.disabled]}
                disabled={selectedDayIdx === DAYS.length - 1}
                onPress={() => setSelectedDayIdx(i => Math.min(DAYS.length - 1, i + 1))}
                accessibilityLabel="Next day"
              >
                <ChevronRight size={16} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Holiday / Break notice banner */}
            {selectedHoliday ? (
              <View style={styles.holidayCard}>
                <CalendarDays size={18} color="#D97706" />
                <View style={styles.holidayBody}>
                  <Text style={styles.holidayTitle}>{selectedHoliday.title}</Text>
                  <Text style={styles.holidaySub}>
                    {selectedHoliday.type === 'break' ? 'Semester break — class reminders paused' : 'Official holiday — no classes scheduled'}
                  </Text>
                </View>
              </View>
            ) : null}

            {/* Vertical schedule cards */}
            <View style={[styles.slotList, selectedHoliday && { opacity: 0.52 }]}>
              {slots.map(({ timeSlot, startStr, endStr, code, venue, name, isNow, isPast, idx }) => {
                const isFree = !code;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.slotCard,
                      isNow && styles.slotNow,
                      isFree && styles.slotFree,
                      !isFree && isPast && !isNow && styles.slotPast,
                    ]}
                    disabled={isFree}
                    activeOpacity={0.78}
                    onPress={() => code && setSelected({ code, name, venue, day: selectedDay, slot: timeSlot })}
                  >
                    <View style={styles.timeCol}>
                      <Text style={[styles.timeText, isNow && styles.timeNow]}>{startStr}</Text>
                      <View style={[styles.timeLine, isNow && styles.timeLineNow]} />
                      <Text style={styles.timeEnd}>{endStr}</Text>
                    </View>

                    {isFree ? (
                      <View style={styles.freeWrap}>
                        <Text style={styles.freeText}>Free</Text>
                      </View>
                    ) : (
                      <View style={styles.infoCol}>
                        <View style={styles.nameRow}>
                          <Text style={[styles.subjectName, isPast && !isNow && styles.subjectPast]}>{name}</Text>
                          {isNow ? (
                            <View style={styles.nowPill}>
                              <Text style={styles.nowPillText}>NOW</Text>
                            </View>
                          ) : null}
                        </View>
                        <View style={styles.metaRow}>
                          <Text style={styles.codeText}>{code}</Text>
                          {venue ? (
                            <View style={styles.venueRow}>
                              <MapPin size={12} color="#64748B" />
                              <Text style={styles.venueText}>{venue}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    )}
                  </TouchableOpacity>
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
      <FriendsCompareModal
        visible={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        myName={profile.value?.studentName?.trim().split(/\s+/)[0] || account || 'Me'}
        myTimetable={timetable}
      />
    </>
  );
}

const styles = createStyles({
  content: { paddingHorizontal: 16, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headerBlock: { flex: 1, minWidth: 0, gap: 2 },
  friendsBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', flexShrink: 0 },
  friendsBtnText: { fontSize: 11.5, fontWeight: '700', color: '#2563EB' },
  title: { fontSize: 23, fontWeight: '700', color: '#0F172A', letterSpacing: -0.5 },
  subtitle: { fontSize: 12, color: '#64748B', fontWeight: '400' },
  alarmCard: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 17, borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', paddingHorizontal: 13, paddingVertical: 12 },
  alarmCardIdle: { borderColor: '#A7F3D0', backgroundColor: '#ECFDF5' },
  alarmIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  alarmIconIdle: { backgroundColor: '#D1FAE5' },
  alarmBody: { flex: 1, minWidth: 0, gap: 1 },
  alarmTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  alarmSub: { fontSize: 11.5, fontWeight: '500', color: '#475569', lineHeight: 16 },
  alarmPill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: '#2563EB' },
  alarmPillText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  diffCard: { borderRadius: 16, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB', paddingHorizontal: 13, paddingVertical: 11, gap: 4 },
  diffHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  diffTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: '#92400E' },
  diffDismiss: { fontSize: 11.5, fontWeight: '700', color: '#B45309' },
  diffLine: { fontSize: 11.5, fontWeight: '500', color: '#78350F', lineHeight: 16 },
  liveCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(16,185,129,0.35)', backgroundColor: 'rgba(16,185,129,0.10)', paddingHorizontal: 14, paddingVertical: 12 },
  liveLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  liveText: { flex: 1, minWidth: 0 },
  liveLabel: { fontSize: 11, fontWeight: '600', color: '#059669' },
  liveTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  countdownBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(16,185,129,0.15)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.28)' },
  countdownText: { fontSize: 12, fontFamily: 'monospace', fontWeight: '700', color: '#059669' },
  dayBar: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chevronBtn: { padding: 6, borderRadius: 10 },
  disabled: { opacity: 0.3 },
  dayTray: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(15,23,42,0.05)', padding: 4, borderRadius: 16 },
  dayPill: { flex: 1, paddingVertical: 7, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dayPillActive: { backgroundColor: '#FFFFFF', shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  dayPillText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  dayPillTextActive: { color: '#0F172A', fontWeight: '700' },
  todayDot: { position: 'absolute', bottom: 3, width: 4, height: 4, borderRadius: 2, backgroundColor: '#2563EB' },
  holidayCard: { flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 16, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FEF3C7', paddingHorizontal: 14, paddingVertical: 12 },
  holidayBody: { flex: 1, minWidth: 0, gap: 1 },
  holidayTitle: { fontSize: 13.5, fontWeight: '700', color: '#92400E' },
  holidaySub: { fontSize: 11.5, fontWeight: '500', color: '#D97706' },
  slotList: { gap: 8 },
  slotCard: { flexDirection: 'row', alignItems: 'stretch', gap: 12, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  slotNow: { backgroundColor: 'rgba(16,185,129,0.10)', borderColor: 'rgba(16,185,129,0.4)' },
  slotFree: { backgroundColor: 'rgba(15,23,42,0.03)', borderColor: 'transparent', opacity: 0.55 },
  slotPast: { backgroundColor: 'rgba(15,23,42,0.03)', borderColor: 'transparent', opacity: 0.58 },
  timeCol: { width: 54, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2 },
  timeText: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  timeNow: { color: '#059669' },
  timeLine: { width: 1, flex: 1, minHeight: 16, backgroundColor: '#E2E8F0', marginVertical: 4 },
  timeLineNow: { backgroundColor: 'rgba(16,185,129,0.5)' },
  timeEnd: { fontSize: 10, color: '#94A3B8' },
  freeWrap: { flex: 1, justifyContent: 'center' },
  freeText: { fontSize: 12, fontStyle: 'italic', color: '#94A3B8' },
  infoCol: { flex: 1, justifyContent: 'center', gap: 4, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  subjectName: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', lineHeight: 19, flexShrink: 1 },
  subjectPast: { color: '#64748B' },
  nowPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(16,185,129,0.2)', borderWidth: 1, borderColor: 'rgba(16,185,129,0.35)' },
  nowPillText: { fontSize: 9.5, fontWeight: '700', color: '#059669' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  codeText: { fontSize: 11.5, fontFamily: 'monospace', color: '#64748B' },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  venueText: { fontSize: 11.5, color: '#64748B' },
  sheet: { padding: 20, gap: 10 },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: UI.ink },
  sheetMeta: { fontSize: 12, fontWeight: '500', color: UI.muted },
});