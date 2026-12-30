import { ALL_DAYS, TIME_SLOTS, parseTime } from '../../src/shared/utils/timetable';
import type {
  AttendanceSubject,
  Schedule,
  Profile,
  Results,
  HourlyAttendance,
  SubjectMarks,
  TodayRecord,
  PastSemester,
  PastInternalRow,
} from './portal/types';
import { parseProfile } from './portal/pages/profile';
import { parseAttendance } from './portal/pages/attendance';
import { parseSchedule } from './portal/pages/schedule';
import { parseResults } from './portal/pages/results';
import { parseHourly } from './portal/pages/hourly';
import { parseToday } from './portal/pages/today';
import { parseMarks, parsePastInternals, parsePastSemesters } from './portal/pages/marks';
import { PortalError } from './portal/http/errors';

export const lifetimes = {
  attendance: 2,
  schedule: 15,
  today: 1,
  results: 5,
  marks: 2,
  hourly: 5,
  past: 15,
};
export type Section = keyof typeof lifetimes;
export const initial: Section[] = ['attendance', 'schedule', 'today', 'results'];
export interface Student {
  profile: Profile;
  attendance: AttendanceSubject[];
  today: TodayRecord[];
  hourly?: HourlyAttendance;
  schedule: Schedule;
  results: Results;
  marks: SubjectMarks[];
  past: PastSemester[];
  archive: Record<string, PastInternalRow[]>;
  history: { date: string; rows: AttendanceSubject[] }[];
  updated: Partial<Record<Section, number>>;
  reminders: boolean;
}
export type Reader = (id: string, semester?: string) => Promise<string>;
export function empty(profile: Profile): Student {
  return {
    profile,
    attendance: [],
    today: [],
    schedule: { subjects: [], timetable: [] },
    results: { cgpa: '', rows: [] },
    marks: [],
    past: [],
    archive: {},
    history: [],
    updated: {},
    reminders: false,
  };
}
export function campusNow(now = new Date()) {
  const date = new Date(now.getTime() + 330 * 60000);
  return {
    date: date.toISOString().slice(0, 10),
    day: ALL_DAYS[date.getUTCDay()],
    minutes: date.getUTCHours() * 60 + date.getUTCMinutes(),
  };
}
export function dateLabel(
  date: string,
  format: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', weekday: 'short' },
) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { ...format, timeZone: 'Asia/Kolkata' });
}
export function dayAt(iso: string, offset: number) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function needed(student: Student, keys: Section[], time: number) {
  return [...new Set(keys)].filter((key) => {
    const at = student.updated[key];
    return (
      !at ||
      time < at ||
      time - at >= lifetimes[key] * 60000 ||
      (key === 'today' && campusNow(new Date(at)).date !== campusNow(new Date(time)).date)
    );
  });
}
export function checked(body: string) {
  if (
    /StudentLoginPage|StudentLoginToPortal|SRM AP Student Login|name=["']txtPassword|please log\s*in|session (?:has )?(?:expired|timed out)/i.test(
      body,
    )
  )
    throw new PortalError('expired');
  if (!body.trim()) throw new PortalError('format');
  return body;
}
export const expired = (e: unknown) =>
  (e instanceof PortalError && e.kind === 'expired') || (e as { code?: string })?.code === 'AUTH';
export async function earlier(read: Reader, id: string) {
  if (!/^\d{1,6}$/.test(id)) throw new PortalError('format');
  return parsePastInternals(checked(await read('23', id)));
}

// Confirm ownership before combining a new report with any data already on the device.
export async function synchronize(
  read: Reader,
  current: Student | null,
  keys: Section[],
  now = new Date(),
) {
  const fetchPage = async (id: string) => checked(await read(id));
  const parsed = parseProfile(await fetchPage('1'));
  const { studentName, registerNo, program, semester, section, specialization } = parsed;
  if (!registerNo?.trim()) throw new PortalError('format');
  const profile = { studentName, registerNo, program, semester, section, specialization };
  if (current && current.profile.registerNo?.toUpperCase() !== registerNo.toUpperCase())
    throw new PortalError('expired');
  const sameTerm = current && semester === current.profile.semester;
  const next: Student = sameTerm
    ? { ...current, profile, updated: { ...current.updated } }
    : empty(profile);
  const jobs: Record<Section, () => Promise<void>> = {
    attendance: async () => {
      const rows = parseAttendance(await fetchPage('3'));
      next.attendance = rows;
      const date = campusNow(now).date;
      if (rows.length)
        next.history = [{ date, rows }, ...next.history.filter((h) => h.date !== date)].slice(0, 200);
    },
    schedule: async () => {
      const [periods, credits] = await Promise.all([fetchPage('10'), fetchPage('2')]);
      next.schedule = parseSchedule(periods, credits);
    },
    today: async () => {
      const page = await fetchPage('33');
      if (!/today.?s? attendance|class=["']row|no (?:attendance|data|classes|record)/i.test(page))
        throw new PortalError('format');
      next.today = parseToday(page);
    },
    results: async () => {
      const page = await fetchPage('6');
      const result = parseResults(page);
      if (
        !result.cgpa &&
        !result.rows.length &&
        !/no (?:record|result|data)|not (?:published|available)/i.test(page)
      )
        throw new PortalError('format');
      next.results = result;
    },
    marks: async () => {
      next.marks = parseMarks(await fetchPage('5'));
    },
    past: async () => {
      next.past = parsePastSemesters(await fetchPage('22'));
    },
    hourly: async () => {
      next.hourly = parseHourly(await fetchPage('4'));
    },
  };
  const targets = [...new Set(sameTerm ? keys : [...initial, ...keys])];
  const done = await Promise.allSettled(
    targets.map(async (key) => {
      await jobs[key]();
      next.updated[key] = now.getTime();
    }),
  );
  if (done.some((r) => r.status === 'rejected' && expired(r.reason))) throw new PortalError('expired');
  return { next, failed: targets.filter((_, i) => done[i].status === 'rejected') };
}

export function ratio(row: AttendanceSubject) {
  const n = Number.parseFloat(row.attendance_percentage);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}
// Hold approved duty/leave credit fixed. Never assume a student earns future leave.
export function forecast(row: AttendanceSubject, attend = 0, skip = 0, goal = 75) {
  const base = Number(row.classes_conducted) || 0;
  const credit = Math.max(0, Math.min(base, Math.round(((base * ratio(row)) / 100) * 100) / 100));
  const total = base + skip + attend;
  const counted = credit + attend;
  const percent = total ? (100 * counted) / total : 0;
  const attendMore = Math.max(0, Math.ceil((total * goal - 100 * counted) / (100 - goal) - 1e-7));
  const canSkip = Math.max(0, Math.floor((100 * counted) / goal - total + 1e-7));
  return { percent, canSkip, attendMore, total, counted };
}
export function scheduleFor(schedule: Schedule, day: string) {
  const record = schedule.timetable.find((r) => r.day.trim().toLowerCase() === day.toLowerCase());
  return (record?.subjects ?? []).flatMap((value, i) => {
    const field = value.trim();
    if (!field || /^(-+|break|lunch|free|na|n\/a)$/i.test(field)) return [];
    const [start, end] = TIME_SLOTS[i]?.split('-') ?? [];
    const [code, room] = field.split(/[()]/).map((s) => s.trim());
    const course = schedule.subjects.find(
      (s) => s.code.replace(/\s/g, '').toUpperCase() === code.replace(/\s/g, '').toUpperCase(),
    );
    return [
      {
        code: course?.code || code,
        title: course?.name || code,
        room: room || course?.classrooms || '',
        teacher: course?.faculty || '',
        start: start ? parseTime(start) : -1,
        end: end ? parseTime(end) : -1,
        slot: i + 1,
      },
    ];
  });
}
export function clock(min: number) {
  if (min < 0) return 'TBA';
  const h = Math.floor(min / 60);
  return (h % 12 || 12) + ':' + String(min % 60).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM');
}
export function remindersFor(schedule: Schedule, start = new Date()) {
  const now = campusNow(start);
  return Array.from({ length: 8 }, (_, i) => dayAt(now.date, i))
    .flatMap((day) => {
      const dayName = ALL_DAYS[new Date(day + 'T00:00:00Z').getUTCDay()];
      return scheduleFor(schedule, dayName).flatMap((item) => {
        if (item.start < 0) return [];
        const at = new Date(Date.parse(day + 'T00:00:00+05:30') + (item.start - 10) * 60000);
        return at > start && at.getTime() <= start.getTime() + 7 * 86400000 ? [{ at, item }] : [];
      });
    })
    .slice(0, 60);
}
