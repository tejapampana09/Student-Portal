import { campusNow, dayAt, empty } from './academics';
import { ALL_DAYS } from '../../src/shared/utils/timetable';

export function sample() {
  const s = empty({
    studentName: 'Aarav Rao',
    registerNo: 'DEMO • 2026',
    program: 'B.Tech CSE',
    section: 'A',
    semester: 'IV',
  });
  const { date } = campusNow();
  const names = [
    'Design and Analysis of Algorithms',
    'Operating Systems',
    'Database Management Systems',
    'Computer Networks',
    'Probability and Statistics',
    'Software Engineering',
  ];
  const codes = ['CSE 204', 'CSE 208', 'CSE 212', 'CSE 214', 'MAT 222', 'CSE 218'];
  const rooms = ['C 304', 'D 102', 'Lab 7', 'C 218', 'A 403', 'Lab 3'];
  const classes = [
    [27, 30],
    [21, 28],
    [32, 36],
    [16, 23],
    [21, 24],
    [24, 28],
  ];
  s.schedule.subjects = names.map((name, i) => ({
    name,
    code: codes[i],
    credit: String(i === 4 ? 3 : 4),
    semester: 'IV',
    faculty: ['Dr. R. Das', 'Prof. K. Rao', 'Dr. N. Singh', 'Dr. S. Reddy', 'Prof. A. Roy', 'Dr. P. Iyer'][
      i
    ],
    ltp: '3-0-2',
    classrooms: rooms[i],
  }));
  s.schedule.timetable = ALL_DAYS.slice(1, 6).map((day, i) => ({
    day,
    subjects: [0, 1, -1, 3, -1, 2, 2, 4].map((n) =>
      n < 0 ? '' : codes[(i + n) % 6] + '(' + rooms[(i + n) % 6] + ')',
    ),
  }));
  s.attendance = classes.map(([p, t], i) => ({
    subject_code: codes[i],
    subject_name: names[i],
    classes_conducted: String(t),
    present: String(p),
    absent: String(t - p),
    present_percentage: ((p * 100) / t).toFixed(2),
    attendance_percentage: ((p * 100) / t).toFixed(2),
    od_ml_taken: '0',
    od_ml_percentage: '0',
  }));
  s.results.rows = ['I', 'II', 'III'].flatMap((semester, k) =>
    ['O', 'A', 'A+', 'A'].map((grade, i) => ({
      semester,
      grade,
      grade_points: String([10, 8, 9, 8][i]),
      code: 'CSE ' + String(101 + 10 * k + i),
      title: ['Programming', 'Mathematics', 'Engineering Lab', 'Data Structures'][i] + ' ' + semester,
      credit: String(i === 2 ? 2 : 4),
    })),
  );
  s.results.cgpa = '8.71';
  s.marks = names.map((subject_name, i) => ({
    subject_code: codes[i],
    subject_name,
    marks_obtained: String(36 + i),
    max_marks: '50',
    exams: [
      { name: 'Mid term', converted: String(20 + i) + '/30', conducted: String(40 + i * 2) + '/60' },
      { name: 'Assignment', conducted: '16/20', converted: '16/20' },
    ],
  }));
  s.past = [{ id: '3', name: 'Semester III' }];
  s.archive['3'] = [
    {
      semester: 'III',
      code: 'CSE 124',
      description: 'Data Structures',
      component_type: 'Assignment',
      mark_obtained: '19',
      max_mark: '20',
    },
  ];
  s.history = [0, 1, 3].map((i) => ({
    date: dayAt(date, -i),
    rows: s.attendance.map((r) => ({
      ...r,
      present: String(+r.present - i),
      classes_conducted: String(+r.classes_conducted - i),
      attendance_percentage: (((+r.present - i) * 100) / (+r.classes_conducted - i)).toFixed(2),
    })),
  }));
  s.hourly = {
    periods: ['1', '2', '3', '4', '5', '6', '7', '8'],
    days: Array.from({ length: 24 }, (_, i) => ({
      date: dayAt(date, -i),
      periods: ['P', i % 3 ? 'P' : 'A', null, 'P', null, i % 4 ? 'P' : 'OD', 'P', i % 5 ? 'P' : 'A'],
    })),
    summary: {
      workingDays: 24,
      totalHours: 144,
      present: 131,
      absent: 13,
      percentage: 90.97,
      calculation: null,
      CL: null,
      ML: null,
      OD: null,
      DA: null,
      LA: null,
      leave: null,
    },
  };
  s.today = [{ date, day: campusNow().day, hour: '1', subject: names[0], status: 'P' }];
  s.updated = Object.fromEntries(
    ['attendance', 'schedule', 'today', 'hourly', 'marks', 'results', 'past'].map((k) => [k, Date.now()]),
  );
  return s;
}
