import { Platform } from 'react-native';
import {
  AndroidImportance,
  getPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { parsePeriod } from '@/portal/period';
import type { Schedule, Subject, TimetableDay } from '@/portal/types';
import { readJson, writeJson } from '@/storage/files';
import { getPreferences } from '@/storage/preferences';

const CHANNEL_ID = 'timetable-changes';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const SLOTS = ['9:00-9:50', '10:00-10:50', '11:00-11:50', '12:00-12:50', '1:00-1:50', '2:00-2:50', '3:00-3:50', '4:00-5:30'];

export type TimetableChangeKind = 'room' | 'subject' | 'added' | 'removed';

export interface TimetableChange {
  id: string;
  day: string;
  slot: string;
  kind: TimetableChangeKind;
  summary: string;
  detectedAt: number;
}

interface StoredTimetableDiff {
  baseline: TimetableDay[];
  changes: TimetableChange[];
}

function diffFile(account: string): string {
  return `timetable-diff-${account.toUpperCase()}`;
}

function findDay(timetable: TimetableDay[], day: string): TimetableDay | undefined {
  return timetable.find(item => item.day.toLowerCase() === day.toLowerCase());
}

export function diffTimetables(
  previous: TimetableDay[] | undefined,
  next: TimetableDay[],
  subjects?: Subject[],
  now = Date.now()
): TimetableChange[] {
  if (!previous?.length || !next.length) return [];
  const names = new Map((subjects ?? []).map(s => [s.code, s.name]));
  const labelOf = (code: string) => {
    const full = names.get(code) ?? code;
    return full.length > 26 ? code : full;
  };
  const changes: TimetableChange[] = [];

  for (const day of DAYS) {
    const oldRow = findDay(previous, day);
    const newRow = findDay(next, day);
    if (!oldRow && !newRow) continue;

    for (let i = 0; i < SLOTS.length; i += 1) {
      const slot = SLOTS[i];
      const before = parsePeriod(oldRow?.subjects[i]);
      const after = parsePeriod(newRow?.subjects[i]);
      const shortDay = day.slice(0, 3);
      const startTime = slot.split('-')[0];

      if (!before.code && after.code) {
        changes.push({
          id: `${day}:${slot}:added:${after.code}`,
          day,
          slot,
          kind: 'added',
          summary: `${shortDay} ${startTime}: Added ${labelOf(after.code)}${after.venue ? ` (${after.venue})` : ''}`,
          detectedAt: now,
        });
      } else if (before.code && !after.code) {
        changes.push({
          id: `${day}:${slot}:removed:${before.code}`,
          day,
          slot,
          kind: 'removed',
          summary: `${shortDay} ${startTime}: Removed ${labelOf(before.code)}`,
          detectedAt: now,
        });
      } else if (before.code && after.code && before.code !== after.code) {
        changes.push({
          id: `${day}:${slot}:subject:${before.code}:${after.code}`,
          day,
          slot,
          kind: 'subject',
          summary: `${shortDay} ${startTime}: ${labelOf(before.code)} → ${labelOf(after.code)}`,
          detectedAt: now,
        });
      } else if (before.code && after.code && before.venue !== after.venue) {
        changes.push({
          id: `${day}:${slot}:room:${before.venue}:${after.venue}`,
          day,
          slot,
          kind: 'room',
          summary: `${shortDay} ${startTime} (${labelOf(after.code)}): Room ${before.venue || 'TBA'} → ${after.venue || 'TBA'}`,
          detectedAt: now,
        });
      }
    }
  }

  return changes;
}

export function getSavedTimetableChanges(account: string | null): TimetableChange[] {
  if (!account) return [];
  const saved = readJson<StoredTimetableDiff>('document', [], diffFile(account));
  return Array.isArray(saved?.changes) ? saved.changes : [];
}

export function dismissTimetableChanges(account: string | null): void {
  if (!account) return;
  const saved = readJson<StoredTimetableDiff>('document', [], diffFile(account));
  if (!saved) return;
  void writeJson('document', [], diffFile(account), { ...saved, changes: [] });
}

async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Timetable changes',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 90, 180],
    lightColor: '#D97706',
  });
}

export async function recordAndNotifyTimetableDiff(
  account: string,
  previous: Schedule | undefined,
  next: Schedule
): Promise<TimetableChange[]> {
  if (!next.timetable.length) return [];
  const saved = readJson<StoredTimetableDiff>('document', [], diffFile(account));
  const baseline = saved?.baseline?.length ? saved.baseline : previous?.timetable;
  const fresh = diffTimetables(baseline, next.timetable, next.subjects);

  if (!baseline?.length) {
    await writeJson('document', [], diffFile(account), { baseline: next.timetable, changes: [] });
    return [];
  }

  if (!fresh.length) return [];

  const merged = [...fresh, ...(saved?.changes ?? [])]
    .filter((item, idx, arr) => arr.findIndex(x => x.id === item.id) === idx)
    .slice(0, 12);

  await writeJson('document', [], diffFile(account), {
    baseline: next.timetable,
    changes: merged,
  });

  if (!getPreferences().timetableAlerts) return fresh;
  const perm = await getPermissionsAsync();
  if (!(perm.granted || perm.status === 'granted')) return fresh;

  await ensureChannel();
  const title =
    fresh.length === 1
      ? 'Timetable updated'
      : `Timetable updated (${fresh.length} changes)`;
  const body =
    fresh.length === 1
      ? fresh[0].summary
      : fresh.slice(0, 3).map(c => c.summary).join(' · ');

  await scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: true,
      data: { kind: 'timetable-change', route: '/timetable' },
    },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
  });

  return fresh;
}
