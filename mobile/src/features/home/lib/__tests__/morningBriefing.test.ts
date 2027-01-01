import { buildMorningBriefings } from '../morningBriefing';
import type { MobileCourse } from '@/features/google';
import type { Schedule } from '@/portal/types';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
}));

jest.mock('@/features/google', () => ({
  getUpcomingAssignments: (courses: MobileCourse[], _s: unknown, _a: unknown, now: number) =>
    courses
      .flatMap(c => c.assignments)
      .filter(a => a.submissionState === 'ASSIGNED' && typeof a.dueMs === 'number' && a.dueMs > now)
      .map(a => ({ assignment: a, courseLabel: 'DBMS', dueMs: a.dueMs as number, countdown: 'in 5h', urgent: true })),
}));

describe('Morning Briefing (8:00 AM IST)', () => {
  const schedule: Schedule = {
    subjects: [{ code: 'CSE 205', name: 'DBMS', ltp: '', credit: '4', semester: '4', faculty: '', classrooms: 'C-201' }],
    timetable: [{ day: 'Monday', subjects: ['CSE 205(C-201)', 'CSE 205(C-201)'] }],
  };

  it('skips holidays cleanly and formats Monday 8:00 AM class summary', () => {
    // Friday Jan 1, 2027 07:00 AM IST (New Year's Day holiday)
    const now = Date.parse('2027-01-01T07:00:00+05:30');
    const items = buildMorningBriefings({ schedule, attendance: [], courses: [], now, days: 4 });

    expect(items[0].at.toISOString()).toBe(new Date('2027-01-01T08:00:00+05:30').toISOString());
    expect(items[0].title).toContain('Holiday');
    expect(items[0].body).toContain('Breakfast:');

    const mon = items.find(i => i.at.toISOString() === new Date('2027-01-04T08:00:00+05:30').toISOString())!;
    expect(mon.title).toContain('Today: 2 classes');
    expect(mon.body).toContain('DBMS at 9:00 (C-201)');
  });
});
