import { gpaFromTotals, parseSemesterNumber, resultTotals, subjectTotals } from '../gpa';

describe('cgpa', () => {
  it('weights by credits and excludes the current semester', () => {
    const rows = [
      { semester: 'I', credit: '4', grade_points: '10' },
      { semester: 'I', credit: '1', grade_points: '5' },
      { semester: 'II', credit: '3', grade_points: '8' },
      { semester: 'III', credit: '3', grade_points: '6' },
    ];
    expect(parseSemesterNumber('III Semester')).toBe(3);
    expect(parseSemesterNumber('4')).toBe(4);
    const prev = resultTotals(rows, 3);
    expect(prev).toEqual({ credits: 8, gradePoints: 69 });
    const current = subjectTotals([
      { credits: 4, grade: 'O' },
      { credits: '2', grade: 'B' },
      { credits: 3, grade: '' },
    ]);
    expect(gpaFromTotals(current)).toBe('8.67');
    expect(gpaFromTotals({
      credits: prev.credits + current.credits,
      gradePoints: prev.gradePoints + current.gradePoints,
    })).toBe('8.64');
  });

  it('rounds half up to two decimals instead of using toFixed', () => {
    expect((1.005).toFixed(2)).toBe('1.00');
    expect(gpaFromTotals({ credits: 1, gradePoints: 1.005 })).toBe('1.01');
    expect(gpaFromTotals({ credits: 0, gradePoints: 0 })).toBeNull();
  });

  it('ignores rows without grade points and includes the selected semester when cumulative', () => {
    const rows = [
      { semester: '1', credit: '4', grade_points: '9' },
      { semester: '2', credit: '3', grade_points: '7' },
      { semester: '2', credit: '2', grade_points: '' },
      { semester: '3', credit: '3', grade_points: '10' },
    ];
    expect(resultTotals(rows, parseSemesterNumber('2') + 1)).toEqual({ credits: 7, gradePoints: 57 });
    expect(gpaFromTotals(resultTotals(rows.filter(r => r.semester === '2')))).toBe('7.00');
  });
});