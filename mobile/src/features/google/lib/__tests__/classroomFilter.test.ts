import { filterCurrentSemesterCourses } from '../classroomFilter';

describe('filterCurrentSemesterCourses', () => {
  const courses = [
    { id: 'c1', name: 'CSE 301 - Database Management Systems', section: 'A', updateTime: '2026-12-01T00:00:00Z' },
    { id: 'c2', name: 'Operating Systems (Sem 5)', section: 'B', updateTime: '2026-11-20T00:00:00Z' },
    { id: 'c3', name: 'CSE 101 - Introduction to Engineering', section: 'Z', updateTime: '2024-09-01T00:00:00Z' },
    { id: 'c4', name: 'CSE 201 Data Structures', section: 'Old', updateTime: '2025-02-01T00:00:00Z' },
  ];

  it('keeps only courses matching the latest semester subjects', () => {
    const subjects = [
      { code: 'CSE 201', name: 'Data Structures', ltp: '3-0-0', credit: '4', semester: '3', faculty: '', classrooms: '' },
      { code: 'CSE 301', name: 'Database Management Systems', ltp: '3-0-0', credit: '4', semester: '5', faculty: '', classrooms: '' },
      { code: 'CSE 305', name: 'Operating Systems', ltp: '3-0-0', credit: '3', semester: '5', faculty: '', classrooms: '' },
    ];
    const res = filterCurrentSemesterCourses(courses, subjects, []);
    expect(res.usedPortalSubjects).toBe(true);
    expect(res.currentCourses.map(c => c.id)).toEqual(['c1', 'c2']);
  });

  it('does not falsely match old semesters on generic stop words like Engineering', () => {
    const subjects = [
      { code: 'ECE 310', name: 'Digital Engineering Systems', ltp: '3-0-0', credit: '3', semester: '5', faculty: '', classrooms: '' },
    ];
    const res = filterCurrentSemesterCourses(courses, subjects, []);
    expect(res.currentCourses).toEqual([]);
  });

  it('matches against attendance subjects when schedule subjects are missing', () => {
    const attendance = [
      {
        subject_code: 'CSE301',
        subject_name: 'Database Management Systems',
        classes_conducted: '20',
        present: '18',
        absent: '2',
        od_ml_taken: '0',
        present_percentage: '90',
        od_ml_percentage: '0',
        attendance_percentage: '90',
      },
    ];
    const res = filterCurrentSemesterCourses(courses, [], attendance);
    expect(res.currentCourses.map(c => c.id)).toEqual(['c1']);
  });

  it('falls back to recent courses when portal data is not synced yet', () => {
    const res = filterCurrentSemesterCourses(courses, [], [], Date.parse('2027-01-01T00:00:00Z'));
    expect(res.usedPortalSubjects).toBe(false);
    expect(res.currentCourses.map(c => c.id)).toEqual(['c1', 'c2']);
  });
});
