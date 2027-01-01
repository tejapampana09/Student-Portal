import type { MobileCourse } from '../classroomApi';
import { buildDueReminderSchedule, formatDueCountdown, getUpcomingAssignments } from '../dueReminders';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
}));
jest.mock('../googleAuth', () => ({
  googleFetchJson: jest.fn(),
  getGoogleAccessToken: jest.fn(async () => 'tok'),
}));

const HOUR = 60 * 60 * 1000;

describe('Upcoming assignment dues (no overdue)', () => {
  const now = Date.parse('2027-01-01T10:00:00+05:30');
  const courses: MobileCourse[] = [
    {
      id: 'c1',
      name: 'CSE 205 Operating Systems',
      topics: [],
      announcements: [],
      materialPosts: [],
      materials: [],
      syncIssues: [],
      detailsLoaded: true,
      assignments: [
        {
          id: 'overdue',
          courseId: 'c1',
          courseName: 'CSE 205 Operating Systems',
          title: 'Old Overdue Lab',
          createdAt: '',
          postedLabel: 'Last week',
          dueMs: now - 3 * HOUR,
          dueLabel: 'Yesterday',
          isOverdue: true,
          submissionState: 'ASSIGNED',
          attachments: [],
          submittedAttachments: [],
        },
        {
          id: 'done',
          courseId: 'c1',
          courseName: 'CSE 205 Operating Systems',
          title: 'Already Submitted',
          createdAt: '',
          postedLabel: 'Today',
          dueMs: now + 5 * HOUR,
          dueLabel: 'Today 3 PM',
          isOverdue: false,
          submissionState: 'TURNED_IN',
          attachments: [],
          submittedAttachments: [],
        },
        {
          id: 'soon',
          courseId: 'c1',
          courseName: 'CSE 205 Operating Systems',
          title: 'Lab 4 Report',
          createdAt: '',
          postedLabel: 'Today',
          dueMs: now + 4 * HOUR,
          dueLabel: 'Today 2 PM',
          isOverdue: false,
          submissionState: 'ASSIGNED',
          attachments: [],
          submittedAttachments: [],
        },
        {
          id: 'later',
          courseId: 'c1',
          courseName: 'CSE 205 Operating Systems',
          title: 'Project Proposal',
          createdAt: '',
          postedLabel: 'Today',
          dueMs: now + 30 * HOUR,
          dueLabel: 'Tomorrow 4 PM',
          isOverdue: false,
          submissionState: 'ASSIGNED',
          attachments: [],
          submittedAttachments: [],
        },
      ],
    },
  ];

  it('excludes overdue and turned-in assignments and sorts strictly ascending', () => {
    const upcoming = getUpcomingAssignments(courses, undefined, undefined, now, 5);
    expect(upcoming.map(u => u.assignment.id)).toEqual(['soon', 'later']);
    expect(upcoming[0].urgent).toBe(true);
    expect(upcoming[1].urgent).toBe(false);
    expect(formatDueCountdown(now + 45 * 60_000, now)).toBe('in 45m');
  });

  it('schedules 24h and 2h reminders only when in the future', () => {
    const upcoming = getUpcomingAssignments(courses, undefined, undefined, now, 5);
    const specs = buildDueReminderSchedule(upcoming, now);
    expect(specs.map(s => s.id)).toEqual([
      'soon:Due in 2h',
      'later:Due in 24h',
      'later:Due in 2h',
    ]);
  });
});
