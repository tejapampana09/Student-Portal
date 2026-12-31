import type { AttendanceSubject, Schedule } from '@/portal/types';
import { buildWidgetSnapshot } from '../widgetSnapshot';

const schedule: Schedule = {
  subjects: [{ code: 'CSE 301', name: 'DBMS', ltp: '3-0-0', credit: '3', semester: '5', faculty: '', classrooms: 'C 909' }],
  timetable: [{ day: 'Monday', subjects: ['CSE 301(C 909)', '', '', '', '', '', '', ''] }],
};

const attendance: AttendanceSubject[] = [
  {
    subject_code: 'CSE 301',
    subject_name: 'DBMS',
    classes_conducted: '20',
    present: '15',
    absent: '5',
    od_ml_taken: '0',
    present_percentage: '75.00',
    od_ml_percentage: '0.00',
    attendance_percentage: '75.00',
  },
];

describe('buildWidgetSnapshot', () => {
  it('shows holiday title instead of next class during holidays or breaks', () => {
    const snap = buildWidgetSnapshot({
      schedule,
      attendance,
      holidayTitle: 'Winter Break for Students',
      now: new Date(2026, 11, 31, 8, 30),
    });
    expect(snap.badge).toBe('HOLIDAY');
    expect(snap.headline).toBe('Winter Break for Students');
    expect(snap.footer).toContain('CSE 301 75%');
  });

  it('shows next upcoming class and room on a normal weekday', () => {
    const snap = buildWidgetSnapshot({
      schedule,
      attendance,
      now: new Date(2027, 1, 8, 8, 30),
    });
    expect(snap.headline).toBe('DBMS');
    expect(snap.detail).toContain('9:00 AM');
    expect(snap.detail).toContain('C 909');
  });

  it('marks ongoing class as NOW', () => {
    const snap = buildWidgetSnapshot({
      schedule,
      attendance,
      now: new Date(2027, 1, 8, 9, 15),
    });
    expect(snap.badge).toBe('NOW');
    expect(snap.detail).toContain('Live');
  });
});
