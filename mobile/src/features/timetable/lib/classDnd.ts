import { getHolidayForDate } from '@/features/calendar';
import { parsePeriod } from '@/portal/period';
import type { Schedule } from '@/portal/types';
import {
  clearClassDndWindows,
  hasDndPermission,
  openDndSettings,
  syncClassDndWindows,
  type ClassDndWindow,
} from '@/shared/lib/quickTools';
import { getPreferences } from '@/storage/preferences';
import { IST_OFFSET } from '../../../../../src/shared/campus/time';
import { findDay, SLOTS } from './timetable';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function slotToMinutes(raw: string): number | null {
  const [h, m] = raw.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return (h < 8 ? h + 12 : h) * 60 + m;
}

/** Build holiday-aware IST [startMs, endMs] windows for the next `days` days, merging contiguous slots. */
export function buildClassDndWindows(schedule: Schedule | undefined, now = Date.now(), days = 7): ClassDndWindow[] {
  const timetable = schedule?.timetable ?? [];
  if (!timetable.length) return [];

  const campusNow = new Date(now + IST_OFFSET);
  const raw: ClassDndWindow[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const midnightUtcMs =
      Date.UTC(campusNow.getUTCFullYear(), campusNow.getUTCMonth(), campusNow.getUTCDate() + offset) - IST_OFFSET;
    const noonCampus = new Date(midnightUtcMs + 12 * 60 * 60_000 + IST_OFFSET);
    const calDate = new Date(noonCampus.getUTCFullYear(), noonCampus.getUTCMonth(), noonCampus.getUTCDate(), 12);
    if (getHolidayForDate(calDate)) continue;

    const dayName = WEEKDAYS[noonCampus.getUTCDay()];
    const row = findDay(timetable, dayName);
    if (!row) continue;

    for (let i = 0; i < SLOTS.length; i += 1) {
      const parsed = parsePeriod(row.subjects[i]);
      if (!parsed.code) continue;
      const [startStr, endStr] = SLOTS[i].split('-');
      const startMin = slotToMinutes(startStr);
      const endMin = slotToMinutes(endStr);
      if (startMin === null || endMin === null || endMin <= startMin) continue;

      const start = midnightUtcMs + startMin * 60_000;
      const end = midnightUtcMs + endMin * 60_000;
      if (end <= now + 5_000) continue;
      raw.push({ start, end });
    }
  }

  raw.sort((a, b) => a.start - b.start);
  const merged: ClassDndWindow[] = [];
  for (const w of raw) {
    const prev = merged[merged.length - 1];
    if (prev && w.start <= prev.end) {
      prev.end = Math.max(prev.end, w.end);
    } else {
      merged.push({ ...w });
    }
  }
  return merged.slice(0, 50);
}

export async function syncClassDndSchedule(schedule: Schedule | undefined, forceClearIfOff = false): Promise<number> {
  if (!getPreferences().classDnd) {
    if (forceClearIfOff) await clearClassDndWindows();
    return 0;
  }
  const granted = await hasDndPermission();
  if (!granted) return 0;
  const windows = buildClassDndWindows(schedule, Date.now(), 7);
  return syncClassDndWindows(windows);
}

export { clearClassDndWindows, hasDndPermission, openDndSettings };
