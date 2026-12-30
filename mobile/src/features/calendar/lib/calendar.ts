import calendar from '../data/academicCalendar.json';

export type Term = 'odd' | 'even' | 'summer';
export type EventStatus = 'completed' | 'ongoing' | 'upcoming';

export interface CalendarEvent {
  title: string;
  day: string;
  start: Date;
  end: Date;
}

function readDate(value: string): Date {
  const [day, month, year] = value.trim().split('.').map(Number);
  return new Date(year, month - 1, day);
}

function toEvents(items: { details?: string; occasion?: string; date: string; day: string }[]): CalendarEvent[] {
  return items.map(item => {
    const [start, end = start] = item.date.split(' - ').map(readDate);
    return { title: item.details ?? item.occasion ?? '', day: item.day, start, end };
  }).sort((a, b) => a.start.getTime() - b.start.getTime());
}

export const NOTES: string[] = calendar.importantNotes;
export const TERMS: Record<Term, { events: CalendarEvent[]; holidays: CalendarEvent[] }> = {
  odd: { events: toEvents(calendar.oddSemesterData), holidays: toEvents(calendar.oddSemesterHolidays) },
  even: { events: toEvents(calendar.evenSemesterData), holidays: toEvents(calendar.evenSemesterHolidays) },
  summer: { events: toEvents(calendar.summerTermData), holidays: [] }
};

export function eventStatus(event: CalendarEvent, now: Date = new Date()): EventStatus {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (event.end < today) return 'completed';
  return event.start <= today ? 'ongoing' : 'upcoming';
}

export function currentTerm(now: Date = new Date()): Term {
  const order: Term[] = ['odd', 'even', 'summer'];
  return order.find(term => TERMS[term].events.some(event => eventStatus(event, now) !== 'completed')) ?? 'odd';
}