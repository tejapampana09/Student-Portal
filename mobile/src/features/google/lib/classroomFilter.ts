import type { AttendanceSubject, Subject } from '@/portal/types';

export interface CourseLike {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  updateTime?: string;
}

const STOP_WORDS = new Set([
  'AND',
  'FOR',
  'THE',
  'WITH',
  'FROM',
  'INTO',
  'LAB',
  'LABORATORY',
  'ENGINEERING',
  'INTRODUCTION',
  'INTRO',
  'FUNDAMENTALS',
  'BASIC',
  'BASICS',
  'ADVANCED',
  'SYSTEM',
  'SYSTEMS',
  'DESIGN',
  'ANALYSIS',
  'PRINCIPLES',
  'CONCEPTS',
  'THEORY',
  'APPLIED',
  'COMPUTER',
  'SCIENCE',
  'COURSE',
  'SECTION',
  'SEMESTER',
  'SRM',
  'SRMAP',
]);

function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function significantWords(raw: string): string[] {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length >= 4 && !/^\d+$/.test(word) && !STOP_WORDS.has(word));
}

function pickCurrentSubjects(subjects?: Subject[], attendance?: AttendanceSubject[]): { code: string; name: string }[] {
  const result = new Map<string, { code: string; name: string }>();

  const list = subjects ?? [];
  const semNumbers = list
    .map(sub => {
      const m = String(sub.semester ?? '').match(/\d+/);
      return m ? Number(m[0]) : 0;
    })
    .filter(n => n > 0);
  const latestSem = semNumbers.length ? Math.max(...semNumbers) : 0;

  for (const sub of list) {
    if (latestSem > 0 && sub.semester) {
      const m = String(sub.semester).match(/\d+/);
      if (m && Number(m[0]) < latestSem) continue;
    }
    const key = normalizeCode(sub.code || sub.name);
    if (key) result.set(key, { code: sub.code, name: sub.name });
  }

  for (const row of attendance ?? []) {
    const key = normalizeCode(row.subject_code || row.subject_name);
    if (key && !result.has(key)) {
      result.set(key, { code: row.subject_code, name: row.subject_name });
    }
  }

  return [...result.values()];
}

export function filterCurrentSemesterCourses<T extends CourseLike>(
  courses: T[],
  subjects?: Subject[],
  attendance?: AttendanceSubject[],
  nowMs: number = Date.now()
): { currentCourses: T[]; usedPortalSubjects: boolean } {
  const active = pickCurrentSubjects(subjects, attendance);

  if (active.length > 0) {
    const matched = courses.filter(course => {
      const rawTarget = `${course.name} ${course.section ?? ''} ${course.descriptionHeading ?? ''}`.toUpperCase();
      const compactTarget = normalizeCode(rawTarget);
      const courseWords = new Set(significantWords(rawTarget));

      return active.some(sub => {
        const cleanCode = normalizeCode(sub.code);
        if (cleanCode.length >= 4 && compactTarget.includes(cleanCode)) {
          return true;
        }
        const subName = sub.name.toUpperCase().trim();
        if (subName.length >= 6 && rawTarget.includes(subName)) {
          return true;
        }
        const subWords = significantWords(subName);
        if (!subWords.length) return false;
        const overlap = subWords.filter(w => courseWords.has(w)).length;
        return subWords.length === 1 ? overlap === 1 : overlap >= 2;
      });
    });

    return { currentCourses: matched, usedPortalSubjects: true };
  }

  // Fallback before SRM subjects sync: prefer courses active within the last 180 days.
  const cutoff = nowMs - 180 * 24 * 60 * 60 * 1000;
  const recent = courses.filter(course => {
    if (!course.updateTime) return false;
    const ts = Date.parse(course.updateTime);
    return Number.isFinite(ts) && ts >= cutoff;
  });

  return { currentCourses: recent.length ? recent : courses, usedPortalSubjects: false };
}
