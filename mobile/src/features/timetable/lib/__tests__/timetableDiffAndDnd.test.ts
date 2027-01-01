import { buildClassDndWindows } from '../classDnd';
import { diffTimetables } from '@/records/timetableAlerts';
import type { Schedule, TimetableDay } from '@/portal/types';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
}));

describe('Timetable diff detector', () => {
  const subjects = [
    { code: 'CSE 205', name: 'DBMS', ltp: '', credit: '3', semester: '4', faculty: '', classrooms: '' },
    { code: 'CSE 206', name: 'OS', ltp: '', credit: '3', semester: '4', faculty: '', classrooms: '' },
  ];

  it('detects room changes, subject swaps, additions, and removals', () => {
    const prev: TimetableDay[] = [
      { day: 'Monday', subjects: ['CSE 205(A-104)', 'CSE 206(B-201)', '', 'CSE 205(A-104)'] },
    ];
    const next: TimetableDay[] = [
      { day: 'Monday', subjects: ['CSE 205(C-301)', 'CSE 205(B-201)', 'CSE 206(A-102)', ''] },
    ];
    const diffs = diffTimetables(prev, next, subjects, 1000);
    expect(diffs.map(d => d.kind)).toEqual(['room', 'subject', 'added', 'removed']);
    expect(diffs[0].summary).toContain('A-104 → C-301');
  });
});

describe('Holiday-aware Auto-Silent DND windows', () => {
  it('builds IST class windows and skips holidays and weekends', () => {
    const schedule: Schedule = {
      subjects: [],
      timetable: [
        { day: 'Friday', subjects: ['CSE 205(A-104)', 'CSE 206(B-102)'] },
        { day: 'Monday', subjects: ['CSE 205(A-104)'] },
        { day: 'Tuesday', subjects: ['CSE 205(A-104)', 'CSE 206(B-102)'] },
      ],
    };
    // Friday Jan 1, 2027 is an official holiday (New Year's Day); Sat/Sun Jan 2-3 are weekend.
    const now = Date.parse('2027-01-01T08:00:00+05:30');
    const windows = buildClassDndWindows(schedule, now, 5);
    expect(windows).toHaveLength(3);
    expect(new Date(windows[0].start).toISOString()).toBe(new Date('2027-01-04T09:00:00+05:30').toISOString());
    expect(new Date(windows[0].end).toISOString()).toBe(new Date('2027-01-04T09:50:00+05:30').toISOString());
    expect(new Date(windows[1].start).toISOString()).toBe(new Date('2027-01-05T09:00:00+05:30').toISOString());
    expect(new Date(windows[2].start).toISOString()).toBe(new Date('2027-01-05T10:00:00+05:30').toISOString());
  });
});
