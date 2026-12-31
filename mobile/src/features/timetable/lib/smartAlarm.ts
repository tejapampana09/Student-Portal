import { getHolidayForDate } from '@/features/calendar';
import { parsePeriod } from '@/portal/period';
import type { Schedule } from '@/portal/types';
import { findDay, SLOTS } from './timetable';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export interface SmartAlarmPlan {
  needed: boolean;
  reason: string;
  dayLabel: string;
  hour?: number;
  minute?: number;
  alarmLabel?: string;
  firstClassName?: string;
  firstClassTime?: string;
  venue?: string;
}

function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h < 8 ? h + 12 : h) * 60 + m;
}

function format12(totalMin: number): string {
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
}

export function planTomorrowAlarm(
  schedule: Schedule | undefined,
  leadMinutes = 75,
  now: Date = new Date()
): SmartAlarmPlan {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dayName = WEEKDAYS[tomorrow.getDay()];

  if (tomorrow.getDay() === 0 || tomorrow.getDay() === 6) {
    return { needed: false, dayLabel: dayName, reason: `No alarm needed — ${dayName} weekend!` };
  }

  const holiday = getHolidayForDate(tomorrow);
  if (holiday) {
    return { needed: false, dayLabel: dayName, reason: `No alarm needed — ${holiday.title}!` };
  }

  const row = findDay(schedule?.timetable ?? [], dayName);
  if (!row) {
    return { needed: false, dayLabel: dayName, reason: 'Timetable not synced for tomorrow yet.' };
  }

  const nameMap = new Map((schedule?.subjects ?? []).map(s => [s.code, s.name]));
  for (let i = 0; i < SLOTS.length; i += 1) {
    const parsed = parsePeriod(row.subjects[i]);
    if (!parsed.code) continue;
    const startMin = toMin(SLOTS[i].split('-')[0]);
    const alarmMin = ((startMin - leadMinutes) % 1440 + 1440) % 1440;
    const hour = Math.floor(alarmMin / 60);
    const minute = alarmMin % 60;
    const name = nameMap.get(parsed.code) ?? parsed.code;
    return {
      needed: true,
      dayLabel: dayName,
      hour,
      minute,
      alarmLabel: format12(alarmMin),
      firstClassName: name,
      firstClassTime: format12(startMin),
      venue: parsed.venue || undefined,
      reason: `First class: ${name} at ${format12(startMin)}${parsed.venue ? ` · ${parsed.venue}` : ''}`,
    };
  }

  return { needed: false, dayLabel: dayName, reason: `No classes scheduled on ${dayName}.` };
}
