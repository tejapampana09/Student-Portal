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
  setNotificationHandler,
} from 'expo-notifications';
import { parsePeriod } from '@/portal/period';
import type { Schedule } from '@/portal/types';
import { readJson, writeJson } from '@/storage/files';
import { getHolidayForDate } from '@/features/calendar';
import { findDay, SLOTS } from '@/features/timetable';

const CHANNEL_ID = 'class-reminders';
const KIND = 'class-reminder';
const LEAD_MINUTES = 10;
const MAX_REMINDERS = 40;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function parseStartTime(slot: string): { hours: number; minutes: number; label: string } | null {
  const start = slot.split('-')[0];
  if (!start) return null;
  const [hRaw, mRaw] = start.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return null;
  const hours = hRaw < 8 ? hRaw + 12 : hRaw;
  const h12 = hours % 12 || 12;
  const label = `${h12}:${String(mRaw).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
  return { hours, minutes: mRaw, label };
}

function reminderFileName(account: string): string {
  return `reminders-${account.toUpperCase()}`;
}

export function getRemindersEnabled(account: string | null): boolean {
  if (!account) return false;
  return !!readJson<{ enabled?: boolean }>('document', [], reminderFileName(account))?.enabled;
}

export function saveRemindersEnabled(account: string, enabled: boolean): void {
  void writeJson('document', [], reminderFileName(account), { enabled });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Class reminders',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 100, 200],
    lightColor: '#195BE2',
  });
}

export async function cancelClassReminders(): Promise<void> {
  const pending = await getAllScheduledNotificationsAsync();
  const owned = pending.filter(item => item.content.data?.kind === KIND);
  await Promise.all(owned.map(item => cancelScheduledNotificationAsync(item.identifier)));
}

export async function syncClassReminders(schedule: Schedule | undefined, requestPermission = false): Promise<number> {
  const current = await getPermissionsAsync();
  let granted = current.granted || current.status === 'granted';
  if (!granted && requestPermission) {
    const asked = await requestPermissionsAsync();
    granted = asked.granted || asked.status === 'granted';
  }
  if (!granted) {
    throw new Error('Allow notifications in Android settings first.');
  }

  await ensureChannel();

  const timetable = schedule?.timetable ?? [];
  const nameMap = new Map((schedule?.subjects ?? []).map(subject => [subject.code, subject.name]));
  const now = new Date();
  const upcoming: { at: Date; title: string; body: string }[] = [];
  let skippedHolidays = 0;

  for (let offset = 0; offset < 7 && upcoming.length < MAX_REMINDERS; offset += 1) {
    const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    // Skip official holidays and winter/summer breaks so students never get unnecessary alerts.
    if (getHolidayForDate(dayDate)) {
      skippedHolidays += 1;
      continue;
    }
    const dayName = WEEKDAYS[dayDate.getDay()];
    const row = findDay(timetable, dayName);
    if (!row) continue;

    for (let i = 0; i < SLOTS.length && upcoming.length < MAX_REMINDERS; i += 1) {
      const parsed = parsePeriod(row.subjects[i]);
      if (!parsed.code) continue;
      const start = parseStartTime(SLOTS[i]);
      if (!start) continue;

      const classTime = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), start.hours, start.minutes, 0, 0);
      const notifyAt = new Date(classTime.getTime() - LEAD_MINUTES * 60_000);
      if (notifyAt.getTime() <= now.getTime() + 15_000) continue;

      const title = nameMap.get(parsed.code) ?? parsed.code;
      const body = [`Starts at ${start.label}`, parsed.venue].filter(Boolean).join(' · ');
      upcoming.push({ at: notifyAt, title, body });
    }
  }

  if (!upcoming.length && requestPermission && skippedHolidays === 0) {
    throw new Error('No upcoming classes found in your timetable yet.');
  }

  await cancelClassReminders();

  for (const item of upcoming) {
    await scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        sound: true,
        data: { kind: KIND },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: item.at,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }

  return upcoming.length;
}
