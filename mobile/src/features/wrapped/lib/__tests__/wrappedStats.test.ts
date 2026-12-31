import { buildWrappedStats } from '../wrappedStats';

describe('buildWrappedStats', () => {
  it('computes hours survived, closest shave, MVP, bunks, and best internal', () => {
    const stats = buildWrappedStats({
      profile: { studentName: 'Teja Pampana', semester: 'Semester 5', registerNo: 'AP23110010001' },
      attendance: [
        {
          subject_code: 'CSE 301',
          subject_name: 'Design and Analysis of Algorithms',
          classes_conducted: '40',
          present: '38',
          absent: '2',
          od_ml_taken: '0',
          present_percentage: '95.0',
          od_ml_percentage: '0',
          attendance_percentage: '95.0',
        },
        {
          subject_code: 'CSE 302',
          subject_name: 'Database Management Systems',
          classes_conducted: '40',
          present: '31',
          absent: '9',
          od_ml_taken: '0',
          present_percentage: '77.5',
          od_ml_percentage: '0',
          attendance_percentage: '77.5',
        },
      ],
      marks: [
        { subject_code: 'CSE 301', subject_name: 'DAA', marks_obtained: '44', max_marks: '50', exams: [] },
        { subject_code: 'CSE 302', subject_name: 'DBMS', marks_obtained: '35', max_marks: '50', exams: [] },
      ],
      results: { cgpa: '8.92', rows: [] },
    });

    expect(stats.firstName).toBe('Teja');
    expect(stats.totalPresent).toBe(69);
    expect(stats.totalAbsent).toBe(11);
    expect(stats.estimatedHours).toBe(58);
    expect(stats.bestSubject?.code).toBe('CSE 301');
    expect(stats.closestShave?.code).toBe('CSE 302');
    expect(stats.closestShaveIsRisk).toBe(false);
    expect(stats.topBunked?.code).toBe('CSE 302');
    expect(stats.bestInternal?.pct).toBe(88);
    expect(stats.cgpa).toBe('8.92');
    expect(stats.archetype.label).toBe('SAFE ZONE ARCHITECT');
  });

  it('handles empty records gracefully', () => {
    const stats = buildWrappedStats({});
    expect(stats.firstName).toBe('Student');
    expect(stats.totalConducted).toBe(0);
    expect(stats.estimatedHours).toBe(0);
    expect(stats.bestSubject).toBeNull();
    expect(stats.closestShave).toBeNull();
    expect(stats.archetype.label).toBe('FRESH START');
  });

  it('flags closest shave as risk when all subjects are below 75%', () => {
    const stats = buildWrappedStats({
      attendance: [
        {
          subject_code: 'CSE 305',
          subject_name: 'Operating Systems',
          classes_conducted: '20',
          present: '13',
          absent: '7',
          od_ml_taken: '0',
          present_percentage: '65',
          od_ml_percentage: '0',
          attendance_percentage: '65',
        },
      ],
    });
    expect(stats.closestShave?.code).toBe('CSE 305');
    expect(stats.closestShaveIsRisk).toBe(true);
    expect(stats.atRiskCount).toBe(1);
    expect(stats.safeCount).toBe(0);
  });
});
