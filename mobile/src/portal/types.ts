export interface Profile {
  studentName?: string;
  registerNo?: string;
  semester?: string;
  program?: string;
  section?: string;
  specialization?: string;
  department?: string;
  institution?: string;
  dob?: string;
  gender?: string;
}

export interface AttendanceSubject {
  subject_code: string;
  subject_name: string;
  classes_conducted: string;
  present: string;
  absent: string;
  od_ml_taken: string;
  present_percentage: string;
  od_ml_percentage: string;
  attendance_percentage: string;
}

export interface TimetableDay {
  day: string;
  subjects: string[];
}

export interface Subject {
  code: string;
  name: string;
  ltp: string;
  credit: string;
  semester: string;
  faculty: string;
  classrooms: string;
}

export interface Schedule {
  timetable: TimetableDay[];
  subjects: Subject[];
}

export interface TodayRecord {
  date: string;
  day: string;
  hour: string;
  subject: string;
  status: 'P' | 'A';
}

export interface ExamMark {
  name: string;
  conducted: string;
  converted: string;
}

export interface SubjectMarks {
  subject_code: string;
  subject_name: string;
  marks_obtained: string;
  max_marks: string;
  exams: ExamMark[];
}

export interface PastSemester {
  id: string;
  name: string;
}

export interface PastInternalRow {
  semester: string;
  code: string;
  description: string;
  component_type: string;
  mark_obtained: string;
  max_mark: string;
}

export interface ResultRow {
  semester: string;
  code: string;
  title: string;
  credit: string;
  grade: string;
  grade_points: string;
}

export interface Results {
  cgpa: string;
  rows: ResultRow[];
}

export interface AttendanceDay {
  date: string;
  periods: (string | null)[];
}

export interface HourlySummary {
  calculation: string | null;
  workingDays: number | null;
  totalHours: number | null;
  present: number | null;
  absent: number | null;
  percentage: number | null;
  leave: number | null;
  CL: number | null;
  ML: number | null;
  OD: number | null;
  DA: number | null;
  LA: number | null;
}

export interface HourlyAttendance {
  periods: string[];
  days: AttendanceDay[];
  summary: HourlySummary;
}
