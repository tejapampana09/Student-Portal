export const TABS = [
  { name: 'home', label: 'Home' },
  { name: 'attendance', label: 'Attendance' },
  { name: 'timetable', label: 'Timetable' },
  { name: 'submit-code', label: 'Capture' },
  { name: 'hourly', label: 'Hourly' },
  { name: 'marks', label: 'Marks' },
  { name: 'past-internals', label: 'Past Internals' },
  { name: 'semester-results', label: 'Sem Results' },
  { name: 'cgpa', label: 'CGPA CAL' },
  { name: 'subjects', label: 'Subjects' },
  { name: 'history', label: 'History' },
  { name: 'feedback', label: 'Feedback' },
  { name: 'mess', label: 'Mess Menu' },
  { name: 'classroom', label: 'Classroom' },
  { name: 'pyqs', label: 'Question Papers' },
  { name: 'gmail', label: 'Mail' },
  { name: 'calendar', label: 'Calendar' },
  { name: 'profile', label: 'Profile' },
  { name: 'settings', label: 'Settings' },
  { name: 'about', label: 'About' },
  { name: 'insights', label: 'Analytics' }
] as const;

export type Tab = (typeof TABS)[number];
export type TabName = Tab['name'];

export function isTab(name: string): name is TabName {
  return TABS.some(tab => tab.name === name);
}