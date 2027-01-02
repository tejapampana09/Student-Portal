import { runGlobalSearch } from '../globalSearch';
import type { MobileCourse, MobileEmailItem } from '@/features/google';
import type { Schedule } from '@/portal/types';

jest.mock('@/features/google', () => ({
  collectCourseDocs: (c: MobileCourse) => c.materials,
  shortCourseLabel: (name: string) => name.split(' ').slice(0, 2).join(' '),
}));

describe('Global search', () => {
  const courses: MobileCourse[] = [
    {
      id: 'c1',
      name: 'CSE 205 DBMS',
      topics: [],
      announcements: [],
      materialPosts: [],
      syncIssues: [],
      detailsLoaded: true,
      materials: [
        {
          id: 'd1',
          title: 'Unit 3 Normalization Slides.pdf',
          url: 'https://drive.google.com/file/d/abc1234567890123/view',
          type: 'PDF',
          courseId: 'c1',
          courseName: 'CSE 205 DBMS',
          topicName: 'Materials',
          uploadedAt: '',
        },
      ],
      assignments: [
        {
          id: 'a1',
          courseId: 'c1',
          courseName: 'CSE 205 DBMS',
          title: 'SQL Lab Exercise',
          createdAt: '',
          postedLabel: 'Today',
          dueMs: null,
          dueLabel: 'Tomorrow',
          isOverdue: false,
          submissionState: 'ASSIGNED',
          attachments: [],
          submittedAttachments: [],
        },
      ],
    },
  ];

  const emails: MobileEmailItem[] = [
    {
      id: 'e1',
      threadId: 't1',
      from: 'COE SRMAP',
      fromEmail: 'coe@srmap.edu.in',
      subject: 'DBMS Mid-Sem Seating Plan',
      snippet: 'Check room C-201',
      date: '1 Jan',
      timestamp: 100,
      unread: true,
      isImportant: true,
    },
  ];

  const schedule: Schedule = {
    timetable: [{ day: 'Monday', subjects: ['CSE 205(C-201)'] }],
    subjects: [{ code: 'CSE 205', name: 'Database Management Systems', ltp: '3-0-0', credit: '3', semester: '4', faculty: 'Dr. Rao', classrooms: 'C-201' }],
  };

  it('finds docs, tasks, emails, and classes matching a single query', () => {
    const hits = runGlobalSearch('dbms', { courses, emails, schedule });
    const categories = new Set(hits.map(h => h.category));
    expect(categories.has('docs')).toBe(true);
    expect(categories.has('tasks')).toBe(true);
    expect(categories.has('mail')).toBe(true);
  });

  it('filters by category and finds room numbers and South Mess dishes', () => {
    const roomHits = runGlobalSearch('c-201', { courses, emails, schedule }, 'classes');
    expect(roomHits.length).toBeGreaterThan(0);

    // Saturday 2027-01-02 menu has Aloo Paratha
    const messHits = runGlobalSearch('aloo paratha', { courses, emails, schedule, now: Date.parse('2027-01-02T08:00:00+05:30') }, 'mess');
    expect(messHits).toHaveLength(1);
    expect(messHits[0].route).toBe('/mess');

    const pyqHits = runGlobalSearch('cse302', {
      courses,
      emails,
      schedule,
      pyqFiles: [{
        fileId: '8094',
        name: 'B.Tech-Regular-CSE 302-Operating Systems - End Term Examination, May 2026.PDF',
        title: 'B.Tech-Regular-CSE 302-Operating Systems - End Term Examination, May 2026',
        code: 'CSE 302',
        examType: 'End Term',
        variant: 'Regular',
        dateLabel: 'May 25th 2026',
        sizeLabel: '2.56MB',
        downloadUrl: 'https://intranet.srmap.edu.in/wp-admin/admin-ajax.php?cdm-download-file-id=sample',
        matchedCurrentSem: true,
      }],
    }, 'pyqs');
    expect(pyqHits).toHaveLength(1);
    expect(pyqHits[0].route).toBe('/pyqs');
  });
});
