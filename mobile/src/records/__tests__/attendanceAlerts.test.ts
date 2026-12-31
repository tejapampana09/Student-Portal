import type { AttendanceSubject } from '@/portal/types';
import { diffAttendance } from '../attendanceAlerts';

function row(code: string, name: string, conducted: number, present: number, absent: number): AttendanceSubject {
  const pct = conducted ? ((present / conducted) * 100).toFixed(2) : '0.00';
  return {
    subject_code: code,
    subject_name: name,
    classes_conducted: String(conducted),
    present: String(present),
    absent: String(absent),
    od_ml_taken: '0',
    present_percentage: pct,
    od_ml_percentage: '0.00',
    attendance_percentage: pct,
  };
}

describe('diffAttendance', () => {
  it('returns empty on initial load with no previous snapshot', () => {
    expect(diffAttendance(undefined, [row('CSE 301', 'DBMS', 10, 8, 2)])).toEqual([]);
  });

  it('alerts when absent count increases', () => {
    const prev = [row('CSE 301', 'DBMS', 10, 8, 2), row('CSE 302', 'OS', 10, 9, 1)];
    const next = [row('CSE 301', 'DBMS', 11, 8, 3), row('CSE 302', 'OS', 11, 10, 1)];
    const alerts = diffAttendance(prev, next);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ kind: 'absent', code: 'CSE 301', delta: 1, present: 8, conducted: 11 });
  });

  it('alerts when percentage drops below 75% without absent increase', () => {
    const prev = [row('CSE 301', 'DBMS', 8, 6, 2)]; // 75%
    const next = [{ ...row('CSE 301', 'DBMS', 8, 5, 2), attendance_percentage: '62.50' }];
    const alerts = diffAttendance(prev, next);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe('below75');
  });
});
