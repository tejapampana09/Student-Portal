import { calculateAbsenceSimulation, calculateSimulatedSubject } from '../simulation';
import { toAttendanceShape } from '../subjects';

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

const timetable = [
  { day: 'Monday', subjects: ['CSE 201(CR-101)', '', 'MAT 112(CR-102)', 'CSE 201(CR-101)'] },
  { day: 'Tuesday', subjects: ['MAT 112(CR-102)'] },
];

describe('attendance simulation', () => {
  it('projects percentages, bunks and required classes', () => {
    const absent = calculateSimulatedSubject(cse, 2);
    expect(absent.simulatedConducted).toBe(42);
    expect(absent.simulatedPercentage).toBe(71.43);
    expect(absent.classesNeeded).toBe(6);
    expect(absent.status).toBe('danger');

    const present = calculateSimulatedSubject(mat, 0, 4);
    expect(present.simulatedPercentage).toBe(91.67);
    expect(present.remainingBunks).toBe(5);
  });

  it('maps selected dates to timetable classes', () => {
    const summary = calculateAbsenceSimulation([cse, mat], timetable, {
      '2026-12-07': 'absent',
      '2026-12-08': 'present',
    });
    expect(summary.totalMissedClasses).toBe(3);
    expect(summary.totalAttendedClasses).toBe(1);
    const cseResult = summary.subjects.find(s => s.subject_code === 'CSE 201')!;
    const matResult = summary.subjects.find(s => s.subject_code === 'MAT 112')!;
    expect(cseResult.missedClasses).toBe(2);
    expect(matResult.missedClasses).toBe(1);
    expect(matResult.attendedClasses).toBe(1);
  });
});