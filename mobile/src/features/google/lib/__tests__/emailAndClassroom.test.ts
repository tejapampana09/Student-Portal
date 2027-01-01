import { collectCourseDocs, getNextDueAssignment, type MobileCourse } from '../classroomApi';
import {
  buildEmailHtmlDocument,
  formatPlainTextAsHtml,
  injectInlineImages,
  sanitizeEmailHtml,
} from '../gmailApi';

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn() },
  isErrorWithCode: () => false,
}));

describe('Gmail HTML formatting and inline images', () => {
  it('cleans Gmail plain-text artifacts and strips image placeholder when image exists', () => {
    const html = formatPlainTextAsHtml(
      'Dear SRM University-*AP* family,\n[image: New Year Greetings.jpg]\n*Best Regards*\nMobile: +91-9110555614 <+91%2091105%2055614>',
      true
    );
    expect(html).toContain('<strong>AP</strong>');
    expect(html).toContain('<strong>Best Regards</strong>');
    expect(html).not.toContain('[image: New Year Greetings.jpg]');
    expect(html).not.toContain('%20');
  });

  it('injects cid inline images and puts unreferenced ones in gallery', () => {
    const res = injectInlineImages('<p>Hi <img src="cid:banner@srmap" /></p>', [
      { contentId: 'banner@srmap', filename: 'a.jpg', mimeType: 'image/jpeg', dataUri: 'data:image/jpeg;base64,AAA' },
      { contentId: 'extra@srmap', filename: 'b.jpg', mimeType: 'image/jpeg', dataUri: 'data:image/jpeg;base64,BBB' },
    ]);
    expect(res.html).toContain('data:image/jpeg;base64,AAA');
    expect(res.unusedImages).toHaveLength(1);
    expect(res.unusedImages[0].filename).toBe('b.jpg');
  });

  it('sanitizes scripts and inline handlers in HTML email', () => {
    const safe = sanitizeEmailHtml('<div onclick="alert(1)"><script>evil()</script><p>Hello</p></div>');
    expect(safe).not.toContain('<script');
    expect(safe).not.toContain('onclick=');
    expect(safe).toContain('<p>Hello</p>');
  });

  it('renders fallback gallery in full HTML document for plain-text email with inline jpg', () => {
    const doc = buildEmailHtmlDocument(
      {
        html: '',
        plain: 'Happy New Year!\n[image: New Year Greetings.jpg]',
        inlineImages: [
          { filename: 'New Year Greetings.jpg', mimeType: 'image/jpeg', dataUri: 'data:image/jpeg;base64,ZZZ' },
        ],
        attachments: [],
      },
      false
    );
    expect(doc).toContain('data:image/jpeg;base64,ZZZ');
    expect(doc).not.toContain('[image: New Year Greetings.jpg]');
  });
});

describe('Classroom docs aggregation and due dates', () => {
  const course: MobileCourse = {
    id: 'c1',
    name: '2024 - ADVANCED JAVA PROGRAMMING - CSE 309',
    topics: [
      { topicId: 't1', name: 'Syllabus' },
      { topicId: 't2', name: 'Materials' },
      { topicId: 't3', name: 'Lab Exercises' },
    ],
    materialPosts: [],
    detailsLoaded: true,
    syncIssues: [],
    materials: [
      {
        id: 'm1',
        title: 'Unit 1 Notes.pdf',
        type: 'PDF',
        url: 'https://drive.google.com/file/d/m1/view',
        courseId: 'c1',
        courseName: 'CSE 309',
        uploadedAt: '2027-01-01T10:00:00Z',
        source: 'Material',
        topicId: 't2',
        topicName: 'Materials',
      },
    ],
    announcements: [
      {
        id: 'a1',
        courseId: 'c1',
        courseName: 'CSE 309',
        text: 'Syllabus attached',
        createdAt: '2027-01-01T11:00:00Z',
        attachments: [
          {
            id: 'm1',
            title: 'Unit 1 Notes.pdf',
            type: 'PDF',
            url: 'https://drive.google.com/file/d/m1/view',
            courseId: 'c1',
            courseName: 'CSE 309',
            uploadedAt: '2027-01-01T11:00:00Z',
            source: 'Message',
          },
          {
            id: 'd2',
            title: 'Lab Sheet.pdf',
            type: 'PDF',
            url: 'https://drive.google.com/file/d/d2/view',
            courseId: 'c1',
            courseName: 'CSE 309',
            uploadedAt: '2027-01-01T12:00:00Z',
            source: 'Message',
            topicId: 't3',
            topicName: 'Lab Exercises',
          },
        ],
      },
    ],
    assignments: [
      {
        id: 'cw1',
        courseId: 'c1',
        courseName: 'CSE 309',
        title: 'Later Task',
        createdAt: '2027-01-01T08:00:00Z',
        postedLabel: 'Posted 1 Jan 2027',
        dueLabel: '10 Jan',
        dueMs: Date.UTC(2027, 0, 10),
        submissionState: 'ASSIGNED',
        isOverdue: false,
        attachments: [],
        submittedAttachments: [],
      },
      {
        id: 'cw2',
        courseId: 'c1',
        courseName: 'CSE 309',
        title: 'Earlier Lab',
        createdAt: '2027-01-01T09:00:00Z',
        postedLabel: 'Posted 1 Jan 2027',
        dueLabel: '3 Jan',
        dueMs: Date.UTC(2027, 0, 3),
        submissionState: 'ASSIGNED',
        isOverdue: false,
        topicId: 't3',
        topicName: 'Lab Exercises',
        attachments: [],
        submittedAttachments: [
          {
            id: 's1',
            title: 'MySubmission.pdf',
            type: 'PDF',
            url: 'https://drive.google.com/file/d/s1/view',
            courseId: 'c1',
            courseName: 'CSE 309',
            uploadedAt: '2027-01-01T13:00:00Z',
            source: 'Submitted',
            topicId: 't3',
            topicName: 'Lab Exercises',
          },
        ],
      },
    ],
  };

  it('collects unique docs across materials, announcements, tasks, and submissions', () => {
    const docs = collectCourseDocs(course);
    expect(docs).toHaveLength(3);
    expect(docs.map(d => d.title)).toEqual(['MySubmission.pdf', 'Lab Sheet.pdf', 'Unit 1 Notes.pdf']);
  });

  it('groups docs by exact Classroom topic order and builds short course labels', () => {
    const { groupCourseDocsByTopic, shortCourseLabel } = jest.requireActual('../classroomApi') as {
      groupCourseDocsByTopic: (c: MobileCourse) => { title: string; items: { title: string }[] }[];
      shortCourseLabel: (name: string) => string;
    };
    const grouped = groupCourseDocsByTopic(course);
    expect(grouped.map(g => g.title)).toEqual(['Materials', 'Lab Exercises']);
    expect(shortCourseLabel(course.name)).toBe('CSE 309');
  });

  it('returns the earliest pending assignment for subject due preview', () => {
    const next = getNextDueAssignment(course);
    expect(next?.title).toBe('Earlier Lab');
  });
});

describe('Drive preview URL helpers', () => {
  it('extracts Drive and Docs IDs and builds embedded preview URLs', () => {
    const { extractDriveFileId, getPreviewUrl } = jest.requireActual('../drivePreview') as {
      extractDriveFileId: (url: string, fallbackId?: string) => string | null;
      getPreviewUrl: (att: { id: string; title: string; type: 'PDF' | 'Drive' | 'Link' | 'YouTube' | 'Form'; url: string; courseId: string; courseName: string; uploadedAt: string }) => string;
    };
    expect(extractDriveFileId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view')).toBe('1AbCdEfGhIjKlMnOpQrStUv');
    expect(getPreviewUrl({
      id: 'x', title: 'Lecture.pdf', type: 'PDF',
      url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view',
      courseId: 'c1', courseName: 'CSE', uploadedAt: '2027-01-01',
    })).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/preview');
    expect(getPreviewUrl({
      id: 'y', title: 'Slides', type: 'Drive',
      url: 'https://docs.google.com/presentation/d/9ZzYyXxWwVvUuTtSsRrQq/edit',
      courseId: 'c1', courseName: 'CSE', uploadedAt: '2027-01-01',
    })).toBe('https://docs.google.com/presentation/d/9ZzYyXxWwVvUuTtSsRrQq/preview');
    expect(getPreviewUrl({
      id: 'z', title: 'Video', type: 'YouTube',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      courseId: 'c1', courseName: 'CSE', uploadedAt: '2027-01-01',
    })).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?playsinline=1&rel=0');
  });
});
