import { diffClassroomUpdates } from '../classroomAlerts';
import type { MobileCourse } from '../classroomApi';
import { fetchGmailMessagesDelta, type MobileEmailItem } from '../gmailApi';

const mockGoogleFetchJson = jest.fn();

jest.mock('../googleAuth', () => ({
  googleFetchJson: (...args: unknown[]) => mockGoogleFetchJson(...args),
  getGoogleAccessToken: jest.fn(async () => 'token'),
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  setNotificationChannelAsync: jest.fn(async () => undefined),
}));

function makeCourse(overrides: Partial<MobileCourse> = {}): MobileCourse {
  return {
    id: 'c1',
    name: 'CSE 205 Operating Systems',
    topics: [],
    announcements: [
      { id: 'a1', courseId: 'c1', courseName: 'CSE 205 Operating Systems', text: 'Quiz tomorrow', createdAt: '', attachments: [] },
    ],
    assignments: [
      {
        id: 'cw1',
        courseId: 'c1',
        courseName: 'CSE 205 Operating Systems',
        title: 'Lab 1',
        createdAt: '',
        postedLabel: 'Today',
        dueMs: null,
        dueLabel: 'Tomorrow 5:00 PM',
        isOverdue: false,
        submissionState: 'ASSIGNED',
        attachments: [],
        submittedAttachments: [],
      },
    ],
    materialPosts: [],
    materials: [],
    syncIssues: [],
    detailsLoaded: true,
    ...overrides,
  };
}

describe('Classroom diff alerts', () => {
  it('stays silent on first baseline sync and records seen IDs', () => {
    const course = makeCourse();
    const { alerts, nextSeenIds } = diffClassroomUpdates(false, [course], []);
    expect(alerts).toHaveLength(0);
    expect(nextSeenIds).toContain('ann:c1:a1');
    expect(nextSeenIds).toContain('cw:c1:cw1');
  });

  it('alerts only for newly arrived items after baseline and deduplicates on repeat', () => {
    const base = makeCourse();
    const baseline = diffClassroomUpdates(false, [base], []);

    const updated = makeCourse({
      announcements: [
        ...base.announcements,
        { id: 'a2', courseId: 'c1', courseName: base.name, text: 'Lab cancelled today', createdAt: '', attachments: [] },
      ],
      materialPosts: [
        {
          id: 'm1',
          courseId: 'c1',
          courseName: base.name,
          title: 'Unit 3 Slides',
          topicName: 'Materials',
          createdAt: '',
          postedLabel: 'Today',
          attachments: [],
        },
      ],
    });

    const first = diffClassroomUpdates(true, [updated], baseline.nextSeenIds);
    expect(first.alerts).toHaveLength(2);
    expect(first.alerts.map(a => a.kind)).toEqual(['announcement', 'material']);

    const repeat = diffClassroomUpdates(true, [updated], first.nextSeenIds);
    expect(repeat.alerts).toHaveLength(0);
  });
});

describe('Gmail delta sync', () => {
  beforeEach(() => {
    mockGoogleFetchJson.mockReset();
  });

  it('fetches metadata only for message IDs missing from disk cache', async () => {
    const cached: MobileEmailItem[] = [
      {
        id: 'm1',
        threadId: 't1',
        from: 'SRMAP',
        fromEmail: 'notice@srmap.edu.in',
        subject: 'Old Circular',
        snippet: 'Already cached',
        date: '1 Jan',
        timestamp: 1000,
        unread: false,
        isImportant: true,
      },
    ];

    mockGoogleFetchJson.mockImplementation(async (url: string) => {
      if (url.includes('?maxResults=')) {
        return { messages: [{ id: 'm2' }, { id: 'm1' }] };
      }
      if (url.includes('/messages/m2?')) {
        return {
          id: 'm2',
          threadId: 't2',
          internalDate: '2000',
          snippet: 'New exam notice',
          labelIds: ['UNREAD'],
          payload: {
            headers: [
              { name: 'Subject', value: 'Exam Schedule' },
              { name: 'From', value: 'Controller <coe@srmap.edu.in>' },
              { name: 'Date', value: 'Fri, 1 Jan 2027 10:00:00 +0530' },
            ],
          },
        };
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const res = await fetchGmailMessagesDelta(cached, 'in:inbox', 30);
    expect(res.addedCount).toBe(1);
    expect(res.messages.map(m => m.id)).toEqual(['m2', 'm1']);
    expect(mockGoogleFetchJson).toHaveBeenCalledTimes(2);
  });
});
