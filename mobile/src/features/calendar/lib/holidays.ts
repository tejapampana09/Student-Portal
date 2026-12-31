import { TERMS, type CalendarEvent } from './calendar';

export interface HolidayInfo {
  title: string;
  type: 'holiday' | 'break';
  start: Date;
  end: Date;
}

export interface NextHolidayInfo {
  title: string;
  date: Date;
  daysAway: number;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function buildHolidayRanges(): HolidayInfo[] {
  const items: HolidayInfo[] = [];

  for (const term of [TERMS.odd, TERMS.even]) {
    for (const holiday of term.holidays) {
      items.push({
        title: holiday.title,
        type: 'holiday',
        start: startOfDay(holiday.start),
        end: startOfDay(holiday.end),
      });
    }

    for (const event of term.events) {
      if (/(?:winter|summer|semester)\s+break|vacation|recess/i.test(event.title)) {
        if (event.end.getTime() > event.start.getTime()) {
          items.push({
            title: event.title,
            type: 'break',
            start: startOfDay(event.start),
            end: startOfDay(event.end),
          });
        }
      }
    }
  }

  // Derive summer break span from "Commencement of Summer Break" until day before next Odd Semester classes.
  const allEvents: CalendarEvent[] = [...TERMS.odd.events, ...TERMS.even.events].sort(
    (a, b) => a.start.getTime() - b.start.getTime()
  );
  const summerStart = allEvents.find(event => /commencement of summer break/i.test(event.title));
  if (summerStart) {
    const nextStart = allEvents.find(
      event => event.start.getTime() > summerStart.start.getTime() && /commencement of odd semester/i.test(event.title)
    );
    if (nextStart) {
      const end = new Date(nextStart.start.getFullYear(), nextStart.start.getMonth(), nextStart.start.getDate() - 1);
      if (end.getTime() >= startOfDay(summerStart.start).getTime()) {
        items.push({
          title: 'Summer Break for Students',
          type: 'break',
          start: startOfDay(summerStart.start),
          end,
        });
      }
    }
  }

  return items.sort((a, b) => a.start.getTime() - b.start.getTime());
}

const ALL_HOLIDAYS: HolidayInfo[] = buildHolidayRanges();

/** Returns the holiday or semester break covering the given calendar date, or null for a normal day. */
export function getHolidayForDate(date: Date): HolidayInfo | null {
  const day = startOfDay(date).getTime();
  // Prefer specific single-day festival/holiday name over a wrapping break if both apply.
  const specific = ALL_HOLIDAYS.find(item => item.type === 'holiday' && day >= item.start.getTime() && day <= item.end.getTime());
  if (specific) return specific;
  return ALL_HOLIDAYS.find(item => day >= item.start.getTime() && day <= item.end.getTime()) ?? null;
}

/** Returns the next upcoming single-day holiday or break start after the given date. */
export function getNextHoliday(from: Date = new Date()): NextHolidayInfo | null {
  const today = startOfDay(from).getTime();
  const next = ALL_HOLIDAYS.find(item => item.start.getTime() > today);
  if (!next) return null;
  const daysAway = Math.round((next.start.getTime() - today) / 86_400_000);
  return { title: next.title, date: next.start, daysAway };
}

/** Maps a Monday-based weekday index (0=Mon..4=Fri) to the calendar date in the same week as `now`. */
export function weekDateForDayIndex(now: Date, dayIndex: number): Date {
  const jsDay = now.getDay();
  const mondayOffset = jsDay === 0 ? 1 : 1 - jsDay;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + mondayOffset + dayIndex);
}
