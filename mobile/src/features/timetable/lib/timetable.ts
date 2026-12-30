import { parsePeriod } from '@/portal/period';
import type { TimetableDay } from '@/portal/types';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
export const SLOTS = ['9:00-9:50', '10:00-10:50', '11:00-11:50', '12:00-12:50', '1:00-1:50', '2:00-2:50', '3:00-3:50', '4:00-5:30'];

export interface ClassPeriod {
  code: string;
  venue: string;
  slot: string;
  start: number;
  end: number;
}

function minutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return (hour < 8 ? hour + 12 : hour) * 60 + minute;
}

export function todayName(now: Date): string {
  return DAYS[now.getDay() - 1] ?? '';
}

export function findDay(timetable: TimetableDay[], day: string): TimetableDay | undefined {
  return timetable.find(item => item.day.toLowerCase() === day.toLowerCase());
}

export function currentClasses(timetable: TimetableDay[], now: Date): { ongoing: ClassPeriod | null; upcoming: ClassPeriod | null } {
  const today = todayName(now);
  const subjects = today ? findDay(timetable, today)?.subjects ?? [] : [];
  const time = now.getHours() * 60 + now.getMinutes();
  const periods = SLOTS.map((slot, index): ClassPeriod => {
    const [start, end] = slot.split('-').map(minutes);
    return { ...parsePeriod(subjects[index]), slot, start, end };
  }).filter(period => period.code);
  return { ongoing: periods.find(period => time >= period.start && time < period.end) ?? null, upcoming: periods.find(period => period.start > time) ?? null };
}

export function countdown(target: number, now: Date): string {
  const seconds = Math.max(0, target * 60 - (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()));
  const hours = Math.floor(seconds / 3600);
  const rest = Math.floor((seconds % 3600) / 60);
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : '', `${seconds % 60}s`].filter(Boolean).join(' ');
}