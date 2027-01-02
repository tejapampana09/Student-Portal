import type { Subject } from '@/portal/types';
import {
  extractCodeFromText,
  filterPyqFolders,
  groupPapersIntoFolders,
  normalizeCode,
  parseExamInfo,
  parsePaperDetails,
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

  it('parses exam year, semester, type (End/Mid Term), and variant from metadata and filename', () => {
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
    expect(parsePaperDetails({
      title: 'Operating Systems',
      abstract: 'B.Tech CSE Odd Sem Dec 2025',
      pdfName: 'B.Tech.-RR_CSE 302-OPERATING SYSTEMS - End Term Examination, Dec 2025.PDF',
    })).toEqual({ examType: 'End Term', variant: 'Re-Reg (RR)' });
    expect(parsePaperDetails({
      title: 'Operating Systems',
      abstract: '',
      pdfName: 'QP-II_CSE 302-OPERATING SYSTEMS - End Term Examination, Dec 2025.PDF',
    })).toEqual({ examType: 'End Term', variant: 'Set II' });
    expect(parsePaperDetails({
      title: 'Operating Systems Mid Term',
      abstract: '',
      pdfName: '',
    })).toEqual({ examType: 'Mid Term', variant: '' });
  });

  it('title-cases ALL CAPS and lowercase titles while preserving acronyms', () => {
    expect(prettyTitle('DESIGN AND ANALYSIS OF ALGORITHMS')).toBe('Design and Analysis of Algorithms');
    expect(prettyTitle('Distributed operating systems')).toBe('Distributed Operating Systems');
    expect(prettyTitle('ADVANCED CMOS DIGITAL IC DESIGN')).toBe('Advanced CMOS Digital IC Design');
  });

  it('merges same-subject papers into one folder and avoids false substring My Sem matches', () => {
    const rawItems = [
      {
        uuid: 'os1',
        handle: '123456789/1',
        name: 'OPERATING SYSTEMS',
        metadata: {
          'dc.title': [{ value: 'OPERATING SYSTEMS' }],
          'dc.identifier.other': [{ value: 'CSE 302' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
        },
      },
      {
        uuid: 'os2',
        handle: '123456789/2',
        name: 'OPERATING SYSTEMS',
        metadata: {
          'dc.title': [{ value: 'OPERATING SYSTEMS' }],
          'dc.identifier.other': [{ value: 'CSC 302' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
        },
      },
      {
        uuid: 'os3',
        handle: '123456789/3',
        name: 'OPERATING SYSTEMS',
        metadata: {
          'dc.title': [{ value: 'OPERATING SYSTEMS' }],
          'dc.date.issued': [{ value: '2025-12-17' }],
          'dc.description.abstract': [{ value: 'B.Tech CSE Odd Sem Dec 2025' }],
        },
      },
      {
        uuid: 'dos1',
        handle: '123456789/4',
        name: 'Distributed operating systems',
        metadata: {
          'dc.title': [{ value: 'Distributed operating systems' }],
          'dc.identifier.other': [{ value: 'CSE 426' }],
          'dc.date.issued': [{ value: '2025-05-05' }],
        },
      },
      {
        uuid: 'mce1',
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
      { code: 'CSE 302', name: 'Operating Systems', ltp: '3-0-2', credit: '4', semester: '5', faculty: 'Dr. A', classrooms: 'C-101' },
    ];
    const folders = groupPapersIntoFolders(papers, currentSubjects, new Set(['os1']));

    // 3 clean folders: Operating Systems (3 papers merged!), Distributed Operating Systems, Industrial Engineering
    expect(folders).toHaveLength(3);
    expect(folders[0].title).toBe('Operating Systems');
    expect(folders[0].papers).toHaveLength(3);
    expect(folders[0].codes).toEqual(['CSE 302', 'CSC 302']);
    expect(folders[0].matchedCurrentSem).toBe(true);
    expect(folders[0].downloadedCount).toBe(1);

    // Distributed Operating Systems stays separate and is NOT falsely marked My Sem
    const dos = folders.find(f => f.title === 'Distributed Operating Systems');
    expect(dos?.matchedCurrentSem).toBe(false);

    // Searching CSE 302 returns ONLY Operating Systems (never CSE 426!)
    expect(filterPyqFolders(folders, { query: 'CSE 302' }).map(f => f.title)).toEqual(['Operating Systems']);
    // Scope mine returns ONLY Operating Systems
    expect(filterPyqFolders(folders, { scope: 'mine' }).map(f => f.title)).toEqual(['Operating Systems']);
    // Year filter works
    expect(filterPyqFolders(folders, { year: '2026' }).map(f => f.code)).toEqual(['MCE 210']);
    // Scope offline returns only saved papers
    const offline = filterPyqFolders(folders, { scope: 'offline', offlineUuids: new Set(['os1']) });
    expect(offline.map(f => f.title)).toEqual(['Operating Systems']);
    expect(offline[0].papers.map(p => p.uuid)).toEqual(['os1']);
  });
});
