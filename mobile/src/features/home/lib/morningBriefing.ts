import { Platform } from 'react-native';
import {
  AndroidImportance,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { getHolidayForDate } from '@/features/calendar';
import { getUpcomingAssignments, type MobileCourse } from '@/features/google';
import { findDay, SLOTS } from '@/features/timetable';
import { parsePeriod } from '@/portal/period';
import type { AttendanceSubject, Schedule } from '@/portal/types';
import { readJson, writeJson } from '@/storage/files';
import { getPreferences } from '@/storage/preferences';
import { IST_OFFSET } from '../../../../../src/shared/campus/time';
import { todaysMenu } from '../../../../../src/shared/mess/menu';

const CHANNEL_ID = 'morning-briefing';
const KIND = 'morning-briefing';
const SYNC_FILE = 'morning-briefing-sync';
const SYNC_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const BRIEFING_HOUR_IST = 8;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface MorningBriefingItem {
  at: Date;
  title: string;
  body: string;
}

export function buildMorningBriefings({
  schedule,
  attendance,
  courses,
  now = Date.now(),
  days = 7,
}: {
  schedule?: Schedule;
  attendance?: AttendanceSubject[];
  courses?: MobileCourse[];
  now?: number;
  days?: number;
}): MorningBriefingItem[] {
  const campusNow = new Date(now + IST_OFFSET);
  const nameMap = new Map((schedule?.subjects ?? []).map(s => [s.code, s.name]));
  const lowestRisk = (attendance ?? [])
    .map(item => ({
      name: item.subject_name || item.subject_code,
      code: item.subject_code,
      pct: parseFloat(item.attendance_percentage || item.present_percentage || '100'),
    }))
    .filter(item => Number.isFinite(item.pct) && item.pct < 78)
    .sort((a, b) => a.pct - b.pct)[0];

  const items: MorningBriefingItem[] = [];
  for (let offset = 0; offset <= days && items.length < 7; offset += 1) {
    const midnightUtcMs =
      Date.UTC(campusNow.getUTCFullYear(), campusNow.getUTCMonth(), campusNow.getUTCDate() + offset) - IST_OFFSET;
    const at = new Date(midnightUtcMs + BRIEFING_HOUR_IST * 60 * 60_000);
    if (at.getTime() <= now + 15_000) continue;

    const noonCampus = new Date(midnightUtcMs + 12 * 60 * 60_000 + IST_OFFSET);
    const calDate = new Date(noonCampus.getUTCFullYear(), noonCampus.getUTCMonth(), noonCampus.getUTCDate(), 12);
    const dayName = WEEKDAYS[noonCampus.getUTCDay()];
    const weekend = dayName === 'Saturday' || dayName === 'Sunday';
    const holiday = getHolidayForDate(calDate);

    const breakfast = todaysMenu(midnightUtcMs + 12 * 60 * 60_000).entries.find(e => e.name === 'Breakfast');
    const breakfastText = breakfast ? `Breakfast: ${breakfast.dishes.slice(0, 3).join(', ')}` : '';

    const upcomingDue = courses?.length
      ? getUpcomingAssignments(courses, schedule?.subjects, attendance, at.getTime(), 1)[0]
      : undefined;
    const dueText = upcomingDue ? `Due ${upcomingDue.countdown}: ${upcomingDue.assignment.title}` : '';

    if (holiday || weekend) {
      const reason = holiday ? `Holiday · ${holiday.title}` : `${dayName} · Weekend`;
      items.push({
        at,
        title: `Good morning! ${reason}`,
        body: [breakfastText, dueText, 'No classes scheduled today.'].filter(Boolean).join(' · '),
      });
      continue;
    }

    const row = findDay(schedule?.timetable ?? [], dayName);
    const classes: { code: string; venue: string; start: string }[] = [];
    if (row) {
      for (let i = 0; i < SLOTS.length; i += 1) {
        const parsed = parsePeriod(row.subjects[i]);
        if (parsed.code) classes.push({ code: parsed.code, venue: parsed.venue, start: SLOTS[i].split('-')[0] });
      }
    }

    const first = classes[0];
    const firstLabel = first
      ? `First: ${nameMap.get(first.code) ?? first.code} at ${first.start}${first.venue ? ` (${first.venue})` : ''}`
      : 'No classes today';
    const lowText = lowestRisk ? `Watch ${lowestRisk.code}: ${lowestRisk.pct.toFixed(1)}%` : '';

    items.push({
      at,
      title: classes.length ? `Today: ${classes.length} class${classes.length === 1 ? '' : 'es'}` : `Good morning! ${dayName}`,
      body: [firstLabel, breakfastText, dueText, lowText].filter(Boolean).join(' · '),
    });
  }

  return items;
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Morning briefing',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 120, 80, 120],
    lightColor: '#2563EB',
  });
}

export async function cancelMorningBriefing(): Promise<void> {
  const pending = await getAllScheduledNotificationsAsync();
  const owned = pending.filter(item => item.content.data?.kind === KIND);
  await Promise.all(owned.map(item => cancelScheduledNotificationAsync(item.identifier)));
}

export async function syncMorningBriefing({
  schedule,
  attendance,
  courses,
  requestPermission = false,
  force = false,
}: {
  schedule?: Schedule;
  attendance?: AttendanceSubject[];
  courses?: MobileCourse[];
  requestPermission?: boolean;
  force?: boolean;
}): Promise<number> {
  if (!requestPermission && !getPreferences().morningBriefing) return 0;
  if (!force && !requestPermission) {
    const last = readJson<{ syncedAt?: number }>('document', [], SYNC_FILE)?.syncedAt ?? 0;
    if (last && Date.now() - last < SYNC_COOLDOWN_MS) return 0;
  }

  const current = await getPermissionsAsync();
  let granted = current.granted || current.status === 'granted';
  if (!granted && requestPermission) {
    const asked = await requestPermissionsAsync();
    granted = asked.granted || asked.status === 'granted';
  }
  if (!granted) {
    if (requestPermission) throw new Error('Allow notifications in Android settings first.');
    return 0;
  }

  await ensureChannel();
  const briefings = buildMorningBriefings({ schedule, attendance, courses, now: Date.now(), days: 7 });
  await cancelMorningBriefing();

  for (const item of briefings) {
    await scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        sound: true,
        data: { kind: KIND, route: '/home' },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: item.at,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }

  await writeJson('document', [], SYNC_FILE, { syncedAt: Date.now() });
  return briefings.length;
}
