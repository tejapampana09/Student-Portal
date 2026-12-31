import { parsePeriod } from '@/portal/period';
import type { AttendanceSubject, Schedule } from '@/portal/types';
import type { WidgetSnapshot } from '@/shared/lib/homeWidget';
import { SLOTS } from '@/features/timetable';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h < 8 ? h + 12 : h) * 60 + m;
}

function fmtTime(min: number): string {
  const h24 = Math.floor(min / 60);
  const m = min % 60;
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
}

export function buildWidgetSnapshot({
  schedule,
  attendance,
  holidayTitle,
  now = new Date(),
}: {
  schedule?: Schedule;
  attendance?: AttendanceSubject[];
  holidayTitle?: string | null;
  now?: Date;
}): WidgetSnapshot {
  const subjects = attendance ?? [];
  let lowest: { name: string; pct: number } | null = null;
  for (const row of subjects) {
    const conducted = Number(row.classes_conducted) || 0;
    if (conducted <= 0) continue;
    const pct = parseFloat(row.attendance_percentage) || 0;
    if (!lowest || pct < lowest.pct) {
      lowest = { name: row.subject_code || row.subject_name, pct };
    }
  }

  const watchFooter = lowest ? `Watch: ${lowest.name} ${Number(lowest.pct.toFixed(1))}%` : 'Open app to sync attendance';
  const badge = lowest ? `${Number(lowest.pct.toFixed(0))}%` : 'PORTAL';

  if (holidayTitle) {
    return {
      badge: 'HOLIDAY',
      headline: holidayTitle,
      detail: 'No classes scheduled today',
      footer: watchFooter,
      updatedAt: fmtTime(now.getHours() * 60 + now.getMinutes()),
    };
  }

  const dayName = WEEKDAYS[now.getDay()];
  const row = (schedule?.timetable ?? []).find(item => item.day?.toLowerCase() === dayName.toLowerCase());
  const nameMap = new Map((schedule?.subjects ?? []).map(item => [item.code, item.name]));
  const minsNow = now.getHours() * 60 + now.getMinutes();

  const periods = row
    ? SLOTS.map((slot, i) => {
        const parsed = parsePeriod(row.subjects[i]);
        const [startStr, endStr] = slot.split('-');
        return {
          code: parsed.code,
          name: nameMap.get(parsed.code) ?? parsed.code,
          venue: parsed.venue,
          start: toMin(startStr),
          end: toMin(endStr),
        };
      }).filter(item => item.code)
    : [];

  const next = periods.find(item => item.end > minsNow);

  if (next) {
    const ongoing = minsNow >= next.start && minsNow < next.end;
    const detail = [
      ongoing ? `Live · Ends ${fmtTime(next.end)}` : fmtTime(next.start),
      next.venue ? `Room ${next.venue}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      badge: ongoing ? 'NOW' : badge,
      headline: next.name,
      detail,
      footer: `${watchFooter} · ${periods.length} today`,
      updatedAt: fmtTime(minsNow),
    };
  }

  if (now.getDay() === 0 || now.getDay() === 6) {
    return {
      badge: 'WEEKEND',
      headline: 'No classes today',
      detail: 'Enjoy your weekend!',
      footer: watchFooter,
      updatedAt: fmtTime(minsNow),
    };
  }

  return {
    badge,
    headline: periods.length ? 'Done for today' : 'No classes scheduled',
    detail: periods.length ? `${periods.length} classes completed` : 'Open app to sync timetable',
    footer: watchFooter,
    updatedAt: fmtTime(minsNow),
  };
}
