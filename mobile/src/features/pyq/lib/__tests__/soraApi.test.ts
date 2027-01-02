import type { Subject } from '@/portal/types';
import {
  extractCodeFromText,
  filterPyqFolders,
  groupPapersIntoFolders,
  normalizeCode,
  parseExamInfo,
  parseSoraItem,
  prettyTitle,
} from '../soraApi';

describe('SORA PYQ helpers', () => {
  it('normalizes subject codes and extracts codes from PDF filenames', () => {
    expect(normalizeCode('CSE 201')).toBe('CSE201');
    expect(normalizeCode('cse-204a')).toBe('CSE204A');
    expect(extractCodeFromText('B.Tech.-RR_CSE 204-DESIGN AND ANALYSIS OF ALGORITHMS - Dec 2025.PDF')).toBe('CSE 204');
    expect(extractCodeFromText('Odd Sem DEC 2025.PDF')).toBe('');
  });

  it('parses exam year, semester, and display label from date and abstract', () => {
    expect(parseExamInfo('2025-12-17', 'B.Tech CSE Odd Sem Dec 2025')).toEqual({
      year: '2025',
      semester: 'Odd',
      examLabel: 'Odd Sem · Dec 2025',
    });
    expect(parseExamInfo('2025-05-05', 'Degree: B.Tech Branch: ME')).toEqual({
      year: '2025',
      semester: 'Even',
      examLabel: 'Even Sem · May 2025',
    });
    expect(parseExamInfo('2026-12-10', '')).toEqual({
      year: '2026',
      semester: 'Odd',
      examLabel: 'Odd Sem · Dec 2026',
    });
  });

  it('pretty-prints ALL CAPS titles while keeping acronyms', () => {
    expect(prettyTitle('DESIGN AND ANALYSIS OF ALGORITHMS')).toBe('Design and Analysis of Algorithms');
    expect(prettyTitle('ADVANCED CMOS DIGITAL IC DESIGN')).toBe('Advanced CMOS Digital IC Design');
  });

  it('groups each subject into its own folder and matches current semester subjects', () => {
    const rawItems = [
      {
        uuid: 'u1',
        handle: '123456789/1',
        name: 'DESIGN AND ANALYSIS OF ALGORITHMS',
        metadata: {
          'dc.title': [{ value: 'DESIGN AND ANALYSIS OF ALGORITHMS' }],
          'dc.identifier.other': [{ value: 'CSE 201' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
          'dc.description.abstract': [{ value: 'B.Tech CSE Odd Sem Dec 2025' }],
          'dc.contributor.author': [{ value: 'Department of Computer Science-SEAS' }],
        },
      },
      {
        uuid: 'u2',
        handle: '123456789/2',
        name: 'Design and Analysis of Algorithms',
        metadata: {
          'dc.title': [{ value: 'Design and Analysis of Algorithms' }],
          'dc.identifier.other': [{ value: 'CSE 201' }],
          'dc.date.issued': [{ value: '2025-05-05' }],
        },
      },
      {
        uuid: 'u3',
        handle: '123456789/3',
        name: 'DESIGN AND ANALYSIS OF ALGORITHMS',
        metadata: {
          'dc.title': [{ value: 'DESIGN AND ANALYSIS OF ALGORITHMS' }],
          'dc.identifier.other': [{ value: 'CSC 203' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
        },
      },
      {
        uuid: 'u4',
        handle: '123456789/4',
        name: 'DESIGN AND ANALYSIS OF ALGORITHMS',
        metadata: {
          'dc.title': [{ value: 'DESIGN AND ANALYSIS OF ALGORITHMS' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
        },
      },
      {
        uuid: 'u5',
        handle: '123456789/5',
        name: 'INDUSTRIAL ENGINEERING',
        metadata: {
          'dc.title': [{ value: 'INDUSTRIAL ENGINEERING' }],
          'dc.identifier.other': [{ value: 'MCE 210' }],
          'dc.date.issued': [{ value: '2026-05-10' }],
        },
      },
    ];
    const papers = rawItems.map(parseSoraItem).filter((p): p is NonNullable<typeof p> => !!p);
    const currentSubjects: Subject[] = [
      { code: 'CSE 201', name: 'Design and Analysis of Algorithms', ltp: '3-0-2', credit: '4', semester: '4', faculty: 'Dr. A', classrooms: 'C-101' },
    ];
    const folders = groupPapersIntoFolders(papers, currentSubjects, new Set(['u1']));

    // CSE 201 (2 papers), CSC 203 (1 paper), uncoded ambiguous DAA (1 paper), MCE 210 (1 paper)
    expect(folders).toHaveLength(4);
    expect(folders[0].code).toBe('CSE 201');
    expect(folders[0].matchedCurrentSem).toBe(true);
    expect(folders[0].papers).toHaveLength(2);
    expect(folders[0].downloadedCount).toBe(1);

    // Search by acronym "daa" matches all 3 DAA folders
    expect(filterPyqFolders(folders, { query: 'daa' })).toHaveLength(3);
    // Search by compact code "cse201" matches only CSE 201
    expect(filterPyqFolders(folders, { query: 'cse201' })).toHaveLength(1);
    // Filter by year 2026 matches only MCE 210
    expect(filterPyqFolders(folders, { year: '2026' }).map(f => f.code)).toEqual(['MCE 210']);
    // Filter by Odd semester keeps only Odd papers
    const odd = filterPyqFolders(folders, { semester: 'Odd' });
    expect(odd.find(f => f.code === 'CSE 201')?.papers).toHaveLength(1);
    // Scope mine keeps exact code match first + same-subject title matches (excluding MCE 210)
    const mineCodes = filterPyqFolders(folders, { scope: 'mine' }).map(f => f.code);
    expect(mineCodes[0]).toBe('CSE 201');
    expect(mineCodes).toContain('CSC 203');
    expect(mineCodes).not.toContain('MCE 210');
    // Scope offline keeps only papers saved offline
    const offline = filterPyqFolders(folders, { scope: 'offline', offlineUuids: new Set(['u1']) });
    expect(offline.map(f => f.code)).toEqual(['CSE 201']);
    expect(offline[0].papers.map(p => p.uuid)).toEqual(['u1']);
  });
});
