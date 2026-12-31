import type { Schedule } from '@/portal/types';
import { planTomorrowAlarm } from '../smartAlarm';

const sampleSchedule: Schedule = {
  subjects: [{ code: 'CSE 301', name: 'DBMS', ltp: '3-0-0', credit: '3', semester: '5', faculty: '', classrooms: 'C 909' }],
  timetable: [
    { day: 'Monday', subjects: ['CSE 301(C 909)', '', '', '', '', '', '', ''] },
    { day: 'Tuesday', subjects: ['', '', 'CSE 301(C 304)', '', '', '', '', ''] },
  ],
};

describe('planTomorrowAlarm', () => {
  it('sets 7:45 AM for a 9:00 AM first class with 75m lead', () => {
    // Sunday Feb 7, 2027 -> tomorrow is Monday Feb 8, 2027
    const plan = planTomorrowAlarm(sampleSchedule, 75, new Date(2027, 1, 7));
    expect(plan.needed).toBe(true);
    expect(plan.hour).toBe(7);
    expect(plan.minute).toBe(45);
    expect(plan.alarmLabel).toBe('7:45 AM');
    expect(plan.firstClassName).toBe('DBMS');
  });

  it('sets 9:45 AM for an 11:00 AM first class', () => {
    // Monday Feb 8 -> Tuesday Feb 9 (slot 2 = 11:00 AM)
    const plan = planTomorrowAlarm(sampleSchedule, 75, new Date(2027, 1, 8));
    expect(plan.needed).toBe(true);
    expect(plan.hour).toBe(9);
    expect(plan.minute).toBe(45);
    expect(plan.alarmLabel).toBe('9:45 AM');
  });

  it('skips alarm on holidays and Winter Break', () => {
    // Dec 31, 2026 -> Jan 1, 2027 (Winter Break)
    const plan = planTomorrowAlarm(sampleSchedule, 75, new Date(2026, 11, 31));
    expect(plan.needed).toBe(false);
    expect(plan.reason).toMatch(/Winter Break/i);
  });

  it('skips alarm on weekends', () => {
    // Friday Feb 12 -> Saturday Feb 13
    const plan = planTomorrowAlarm(sampleSchedule, 75, new Date(2027, 1, 12));
    expect(plan.needed).toBe(false);
    expect(plan.reason).toMatch(/weekend/i);
  });
});
