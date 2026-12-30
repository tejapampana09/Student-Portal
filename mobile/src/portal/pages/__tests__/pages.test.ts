import { parseAttendance } from '../attendance';
import { parseHourly, readDate } from '../hourly';
import { parseMarks, parsePastInternals, parsePastSemesters } from '../marks';
import { parseProfile } from '../profile';
import { parseResults } from '../results';
import { parseSchedule } from '../schedule';
import { parseToday } from '../today';

const row = (...cells: string[]) => `<tr>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;

describe('page readers', () => {
  it('reads attendance', () => {
    const [subject] = parseAttendance(`<table id="tblSubjectWiseAttendance"><tr><th>Code</th></tr>${row('CSE 201', 'Data Structures', '40', '30', '10', '2', '75.00', '5.00', '80.00')}</table>`);
    expect(subject).toEqual({ subject_code: 'CSE 201', subject_name: 'Data Structures', classes_conducted: '40', present: '30', absent: '10', od_ml_taken: '2', present_percentage: '75.00', od_ml_percentage: '5.00', attendance_percentage: '80.00' });
  });

  it('separates an empty attendance page from an unknown one', () => {
    expect(parseAttendance('<p>No records found</p>')).toEqual([]);
    expect(() => parseAttendance('<p>Something else</p>')).toThrow();
  });

  it('reads the timetable, subjects and credits', () => {
    const table = `<table>${row('Monday', 'CSE 201(CR-1)', '')}${row('Tuesday', '', 'MAT 112(CR-2)')}</table><table>${row('CSE 201', 'Data Structures', '3-0-0', 'Dr. Example', 'CR-1')}</table>`;
    const schedule = parseSchedule(table, `<table class="table table-striped">${row('3', 'CSE 201', 'Data Structures', '4')}</table>`);
    expect(schedule.timetable).toEqual([{ day: 'Monday', subjects: ['CSE 201(CR-1)', ''] }, { day: 'Tuesday', subjects: ['', 'MAT 112(CR-2)'] }]);
    expect(schedule.subjects).toEqual([{ code: 'CSE 201', name: 'Data Structures', ltp: '3-0-0', faculty: 'Dr. Example', classrooms: 'CR-1', credit: '4', semester: '3' }]);
  });

  it('reads marks with their exams', () => {
    const html = `<table class="table table-striped table-bordered">${row('CSE 201', 'Data Structures', '18', '25')}<tr><td><table>${row('Mid', '36', '18')}</table></td></tr></table>`;
    expect(parseMarks(html)).toEqual([{ subject_code: 'CSE 201', subject_name: 'Data Structures', marks_obtained: '18', max_marks: '25', exams: [{ name: 'Mid', conducted: '36', converted: '18' }] }]);
  });

  it('reads past semesters and internals', () => {
    expect(parsePastSemesters('<button onclick="funEarlierInternalMarks(4)">Semester II</button>')).toEqual([{ id: '4', name: 'Semester II' }]);
    expect(parsePastInternals(`<table>${row('Semester', 'Code', 'Name', 'Type', 'Mark', 'Max')}${row('II', 'CSE 101', 'Programming', 'Mid', '20', '25')}</table>`)).toHaveLength(1);
  });

  it('reads results', () => {
    const results = parseResults(`<p>CGPA : 8.75</p><table>${row('I', 'x', 'CSE 101', 'Programming', '4', 'A', '9', '', '')}</table>`);
    expect(results.cgpa).toBe('8.75');
    expect(results.rows[0]).toMatchObject({ semester: 'I', code: 'CSE 101', grade: 'A', grade_points: '9' });
  });

  it('reads the profile', () => {
    const profile = parseProfile(`<table>${row('Student Name', ':', 'Test Student')}${row('Register No.', ':', 'AP00000000000')}${row('Program / Section', ':', "B.Tech / 'A'")}${row('D.O.B. / Gender', ':', '01/01/2005 / Male')}</table>`);
    expect(profile).toMatchObject({ studentName: 'Test Student', registerNo: 'AP00000000000', program: 'B.Tech', section: 'A', dob: '01/01/2005', gender: 'Male' });
  });

  it('reads what was marked today', () => {
    expect(parseToday('<div class="row"><div>29-Dec-2026</div><div>Tuesday</div><div>2</div><div>CSE 201</div><div>P</div></div>')).toEqual([{ date: '29-Dec-2026', day: 'Tuesday', hour: '2', subject: 'CSE 201', status: 'P' }]);
  });

  it('reads hourly attendance', () => {
    const html = `<input id="hdnHrsPresent" value="3"><input id="hdnPresentPercentage" value="75%"><table class="att-table"><tr><th>Attendance Date</th><th>1</th><th>2</th><th>3</th></tr>${row('01-Dec-2026', 'P', 'Absent', '-')}<tr><td>02-Dec-2026</td><td colspan="2" class="OD"></td><td>P</td></tr></table>`;
    const report = parseHourly(html);
    expect(report.periods).toEqual(['1', '2', '3']);
    expect(report.days).toEqual([{ date: '2026-12-02', periods: ['OD', 'OD', 'P'] }, { date: '2026-12-01', periods: ['P', 'A', null] }]);
    expect(report.summary).toMatchObject({ present: 3, percentage: 75, absent: null });
    expect(() => parseHourly('<p>Something else</p>')).toThrow();
  });

  it('refuses impossible dates', () => {
    expect(readDate('31-02-2026')).toBeNull();
    expect(readDate('05/03/2026')).toBe('2026-03-05');
  });
});