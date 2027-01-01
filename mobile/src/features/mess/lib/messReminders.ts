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
import { readJson, writeJson } from '@/storage/files';
import { getPreferences } from '@/storage/preferences';
import { IST_OFFSET } from '../../../../../src/shared/campus/time';
import { todaysMenu, type Meal } from '../../../../../src/shared/mess/menu';

const CHANNEL_ID = 'mess-reminders';
const KIND = 'mess-reminder';
const SYNC_FILE = 'mess-reminders-sync';
const SYNC_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const MAX_MEAL_ALERTS = 28;

export interface UpcomingMessAlert {
  meal: Meal;
  at: Date;
  title: string;
  body: string;
}

export function parseClockMinutes(label: string): number | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const rawHour = Number(match[1]);
  const minutes = Number(match[2]);
  if (rawHour < 1 || rawHour > 12 || minutes < 0 || minutes > 59) return null;
  let hour24 = rawHour % 12;
  if (match[3].toUpperCase() === 'PM') hour24 += 12;
  return hour24 * 60 + minutes;
}

function summarizeDishes(dishes: string[]): string {
  const line = dishes.filter(Boolean).join(', ');
  if (line.length <= 130) return line;
  return `${line.slice(0, 128).trimEnd()}…`;
}

/** Build upcoming South Mess start-time notifications using SRM AP IST meal hours. */
export function buildUpcomingMessAlerts(now = Date.now(), days = 7): UpcomingMessAlert[] {
  const campusNow = new Date(now + IST_OFFSET);
  const alerts: UpcomingMessAlert[] = [];

  for (let offset = 0; offset <= days && alerts.length < MAX_MEAL_ALERTS; offset += 1) {
    const midnightUtcMs =
      Date.UTC(campusNow.getUTCFullYear(), campusNow.getUTCMonth(), campusNow.getUTCDate() + offset) - IST_OFFSET;
    const menu = todaysMenu(midnightUtcMs + 12 * 60 * 60_000);

    for (const entry of menu.entries) {
      if (alerts.length >= MAX_MEAL_ALERTS) break;
      const startPart = entry.time.split('–')[0]?.trim() ?? '';
      const startMinutes = parseClockMinutes(startPart);
      if (startMinutes === null) continue;

      const at = new Date(midnightUtcMs + startMinutes * 60_000);
      if (at.getTime() <= now + 15_000) continue;

      const dishSummary = summarizeDishes(entry.dishes);
      alerts.push({
        meal: entry.name,
        at,
        title: `South Mess · ${entry.name} started`,
        body: dishSummary ? `${entry.time} · ${dishSummary}` : `Serving ${entry.time}`,
      });
    }
  }

  return alerts;
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Mess meal alerts',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 150, 80, 150],
    lightColor: '#10B981',
  });
}

export async function cancelMessReminders(): Promise<void> {
  const pending = await getAllScheduledNotificationsAsync();
  const owned = pending.filter(item => item.content.data?.kind === KIND);
  await Promise.all(owned.map(item => cancelScheduledNotificationAsync(item.identifier)));
}

export async function syncMessReminders(requestPermission = false, force = false): Promise<number> {
  if (!requestPermission && !getPreferences().messAlerts) return 0;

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
  const upcoming = buildUpcomingMessAlerts(Date.now(), 7);
  await cancelMessReminders();

  for (const item of upcoming) {
    await scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        sound: true,
        data: { kind: KIND, route: '/mess', meal: item.meal },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DATE,
        date: item.at,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  }

  await writeJson('document', [], SYNC_FILE, { syncedAt: Date.now() });
  return upcoming.length;
}
