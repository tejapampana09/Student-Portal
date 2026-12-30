import { countTodayAttendance, toAttendanceShape } from '../subjects';

const cse = toAttendanceShape({
  subject_code: 'CSE 201',
  subject_name: 'Data Structures',
  present: '30',
  classes_conducted: '40',
  absent: '10',
  od_ml_taken: '0',
  present_percentage: '0',
  od_ml_percentage: '0',
  attendance_percentage: '75',
});

const mat = toAttendanceShape({
  subject_code: 'MAT 112',
  subject_name: 'Linear Algebra',
  present: '18',
  classes_conducted: '20',
  absent: '2',
  od_ml_taken: '0',
  present_percentage: '0',
  od_ml_percentage: '0',
  attendance_percentage: '90',
});

describe('attendance subjects', () => {
  it("matches today's records to subjects", () => {
    const counts = countTodayAttendance(
      [
        { subject: 'CSE 201 - Data Structures', status: 'P' },
        { subject: 'MAT112', status: 'A' },
        { subject: 'Unknown', status: 'P' },
      ],
      [cse, mat]
    );
    expect(counts.get('CSE 201')).toEqual({ p: 1, a: 0 });
    expect(counts.get('MAT 112')).toEqual({ p: 0, a: 1 });
    expect(counts.size).toBe(2);
  });
});