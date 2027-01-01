import { campusTime, clock } from './time';

type Holiday = { title: string; type: 'break' | 'holiday'; end: Date };
type Day = { day: string; subjects: (string | null)[] };
type Subject = { code: string; venue: string };

function slotMinutes(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  // Campus slots start at 9 AM, with 1:00 through 5:30 in the afternoon.
  return (hour < 8 ? hour + 12 : hour) * 60 + minute;
}

export function homeDay(
  now: number,
  timetable: Day[],
  slots: string[],
  parse: (raw: string) => Subject,
  holidayForDate: (date: Date) => Holiday | null,
) {
  const campus = campusTime(now);
  const { day, weekend, minutes, calendarDate } = campus;
  const holiday = holidayForDate(calendarDate);
  const row = timetable.find(item => item.day.toLowerCase() === day.toLowerCase());
  const periods = holiday || weekend ? [] : slots.flatMap((slot, index) => {
    const raw = row?.subjects[index]?.trim();
    if (!raw || raw === '-') return [];
    const subject = parse(raw);
    if (!subject.code) return [];
    const [start, end] = slot.split('-').map(slotMinutes);
    return [{
      ...subject, slot, start, end, time: `${clock(start)} – ${clock(end)}`,
      done: minutes >= end, live: minutes >= start && minutes < end,
    }];
  });
  const next = periods.find(period => !period.done);
  const available = !!timetable.length || weekend || !!holiday;
  const title = holiday?.title.replace(/ for students$/i, '') ?? (
    periods.length ? 'Classes finished' : available ? 'No classes today' : 'Timetable unavailable'
  );
  const detail = holiday?.type === 'break'
    ? `Through ${holiday.end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
    : holiday ? 'No classes today'
    : periods.length ? `${periods.length} ${periods.length === 1 ? 'class' : 'classes'} on today’s timetable`
    : !available ? 'Open your timetable to check for updates'
    : weekend ? 'Enjoy your weekend' : 'Your schedule is clear';
  const label = next ? (next.live ? 'In class' : 'Next class')
    : holiday ? (holiday.type === 'break' ? 'Campus break' : 'Holiday') : 'Today';
  return { ...campus, holiday, periods, next, available, label, title, detail };
}

type AttendanceRow = {
  subject_code: string;
  subject_name?: string;
  classes_conducted: string | number;
  attendance_percentage: string | number;
};

export function attendanceSummary(rows: AttendanceRow[]) {
  // Weight reported percentages by class count to retain approved leave credit.
  const subjects = rows.flatMap(row => {
    const conducted = Number(row.classes_conducted);
    const percent = parseFloat(String(row.attendance_percentage));
    if (!(conducted > 0) || !Number.isFinite(percent)) return [];
    return [{ code: row.subject_code, name: row.subject_name || row.subject_code, percent, conducted }];
  });
  const total = subjects.reduce((sum, item) => sum + item.conducted, 0);
  const weighted = subjects.reduce((sum, item) => sum + item.percent * item.conducted, 0);
  return {
    average: total ? `${(weighted / total).toFixed(1)}%` : '—',
    watch: subjects.sort((a, b) => a.percent - b.percent).slice(0, 3),
  };
}
