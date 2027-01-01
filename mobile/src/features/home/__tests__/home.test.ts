import { getHolidayForDate } from '@/features/calendar';
import { SLOTS } from '@/features/timetable';
import { parsePeriod } from '@/portal/period';
import { attendanceSummary, homeDay } from '../../../../../src/shared/campus/home';

const subjects = ['CSE 101(A-101)', '-', '', '', 'MAT 102(B-202)'];
const timetable = ['Wednesday', 'Friday', 'Saturday'].map(day => ({ day, subjects }));
const at = (time: string, date = '2027-02-10') =>
  homeDay(Date.parse(`${date}T${time}+05:30`), timetable, SLOTS, parsePeriod, getHolidayForDate);

describe('Home', () => {
  it('shows the correct venue, skips gaps and treats a slot end as exclusive', () => {
    expect(at('08:59').next).toMatchObject({ code: 'CSE 101', venue: 'A-101', live: false });
    expect(at('09:00').next?.live).toBe(true);
    expect(at('09:50').next).toMatchObject({ code: 'MAT 102', time: '1:00 PM – 1:50 PM', live: false });
    expect(at('13:00').next?.live).toBe(true);
    expect(at('13:50').next).toBeUndefined();
    expect(at('14:00').periods.filter(item => item.done)).toHaveLength(2);
  });

  it('suppresses regular classes on a campus break, a holiday and the weekend', () => {
    expect(at('09:00', '2027-01-01')).toMatchObject({ title: 'Winter Break', periods: [], detail: 'Through 3 Jan' });
    expect(at('09:00', '2027-01-15').label).toBe('Holiday');
    expect(at('09:00', '2027-02-13').periods).toEqual([]);
  });

  it('distinguishes an empty schedule from a day with no classes', () => {
    expect(homeDay(Date.parse('2027-02-10T09:00+05:30'), [], SLOTS, parsePeriod, getHolidayForDate).available).toBe(false);
    expect(at('09:00', '2027-02-11').title).toBe('No classes today');
  });

  it('weights percentages by classes held and ignores empty data', () => {
    expect(attendanceSummary([])).toEqual({ average: '—', watch: [] });
    const summary = attendanceSummary([
      { subject_code: 'A', classes_conducted: '30', attendance_percentage: '90%' },
      { subject_code: 'B', classes_conducted: '0', attendance_percentage: '0' },
      { subject_code: 'C', classes_conducted: '10', attendance_percentage: '70' },
    ]);
    expect(summary.average).toBe('85.0%');
    expect(summary.watch.map(s => s.name)).toEqual(['C', 'A']);
  });
});
