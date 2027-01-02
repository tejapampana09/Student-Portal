import { collectCourseDocs, shortCourseLabel, type MobileAttachment, type MobileCourse, type MobileEmailItem } from '@/features/google';
import type { IntranetFileItem } from '@/features/pyq';
import { SLOTS } from '@/features/timetable';
import { parsePeriod } from '@/portal/period';
import type { Schedule } from '@/portal/types';
import { todaysMenu } from '../../../../../src/shared/mess/menu';

export type SearchCategory = 'all' | 'docs' | 'pyqs' | 'tasks' | 'mail' | 'classes' | 'mess';

export interface SearchHit {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  title: string;
  subtitle: string;
  badge: string;
  route?: '/classroom' | '/pyqs' | '/gmail' | '/timetable' | '/mess' | '/attendance';
  attachment?: MobileAttachment;
  score: number;
}

export interface GlobalSearchSources {
  courses: MobileCourse[];
  emails: MobileEmailItem[];
  pyqFiles?: IntranetFileItem[];
  schedule?: Schedule;
  now?: number;
}

function matchScore(query: string, primary: string, secondary: string): number {
  const p = primary.toLowerCase();
  const s = secondary.toLowerCase();
  if (p === query) return 100;
  if (p.startsWith(query)) return 85;
  if (p.includes(query)) return 70;
  if (s.includes(query)) return 45;
  return 0;
}

export function runGlobalSearch(
  rawQuery: string,
  sources: GlobalSearchSources,
  category: SearchCategory = 'all'
): SearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const compactQ = q.replace(/[^a-z0-9]/g, '');
  const hits: SearchHit[] = [];

  if (category === 'all' || category === 'docs') {
    const seen = new Set<string>();
    for (const course of sources.courses) {
      const courseShort = shortCourseLabel(course.name);
      for (const doc of collectCourseDocs(course)) {
        const key = `${doc.id}:${doc.url}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const sub = `${courseShort} · ${doc.topicName || doc.source || doc.type}${doc.postedLabel ? ` · ${doc.postedLabel}` : ''}`;
        const score = matchScore(q, doc.title, `${course.name} ${doc.topicName ?? ''} ${doc.subtitle ?? ''}`);
        if (score > 0) {
          hits.push({
            id: `doc:${key}`,
            category: 'docs',
            title: doc.title,
            subtitle: sub,
            badge: doc.type,
            route: '/classroom',
            attachment: doc,
            score: score + 4,
          });
        }
      }
    }
  }

  if (category === 'all' || category === 'pyqs') {
    for (const p of sources.pyqFiles ?? []) {
      const codeNorm = p.code.toLowerCase().replace(/[^a-z0-9]/g, '');
      const acro = p.title
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w && !['and', 'of', 'the', 'for', 'in', 'to'].includes(w.toLowerCase()))
        .map(w => w[0].toLowerCase())
        .join('');
      let score = matchScore(q, `${p.title} ${p.code}`, `${p.examType} ${p.variant} ${p.dateLabel}`);
      if (!score && compactQ.length >= 2 && (codeNorm.includes(compactQ) || acro.startsWith(compactQ))) {
        score = 80;
      }
      if (score > 0) {
        hits.push({
          id: `pyq:${p.fileId}`,
          category: 'pyqs',
          title: p.title,
          subtitle: [p.code || null, p.examType !== 'Other' ? p.examType : null, p.sizeLabel || null].filter(Boolean).join(' · '),
          badge: p.examType !== 'Other' ? p.examType : 'PYQ',
          route: '/pyqs',
          score: score + 3,
        });
      }
    }
  }

  if (category === 'all' || category === 'tasks') {
    for (const course of sources.courses) {
      const courseShort = shortCourseLabel(course.name);
      for (const a of course.assignments) {
        const sub = `${courseShort} · ${a.dueLabel}${a.topicName ? ` · ${a.topicName}` : ''}`;
        const score = matchScore(q, a.title, `${course.name} ${a.description ?? ''} ${a.topicName ?? ''}`);
        if (score > 0) {
          hits.push({
            id: `task:${a.id}`,
            category: 'tasks',
            title: a.title,
            subtitle: sub,
            badge: a.submissionState !== 'ASSIGNED' ? 'Done' : 'Task',
            route: '/classroom',
            score: score + 2,
          });
        }
      }
    }
  }

  if (category === 'all' || category === 'mail') {
    for (const m of sources.emails) {
      const sub = `${m.from} · ${m.date}`;
      const score = matchScore(q, m.subject, `${m.from} ${m.fromEmail} ${m.snippet}`);
      if (score > 0) {
        hits.push({
          id: `mail:${m.id}`,
          category: 'mail',
          title: m.subject,
          subtitle: sub,
          badge: m.unread ? 'Unread' : 'Mail',
          route: '/gmail',
          score,
        });
      }
    }
  }

  if (category === 'all' || category === 'classes') {
    const subjects = sources.schedule?.subjects ?? [];
    const nameMap = new Map(subjects.map(s => [s.code, s.name]));
    for (const s of subjects) {
      const score = matchScore(q, `${s.name} ${s.code}`, s.faculty ?? '');
      if (score > 0) {
        hits.push({
          id: `sub:${s.code}`,
          category: 'classes',
          title: s.name,
          subtitle: [s.code, s.faculty].filter(Boolean).join(' · '),
          badge: 'Subject',
          route: '/attendance',
          score: score + 3,
        });
      }
    }
    for (const row of sources.schedule?.timetable ?? []) {
      for (let i = 0; i < SLOTS.length; i += 1) {
        const parsed = parsePeriod(row.subjects[i]);
        if (!parsed.code) continue;
        const name = nameMap.get(parsed.code) ?? parsed.code;
        const sub = `${row.day.slice(0, 3)} ${SLOTS[i]}${parsed.venue ? ` · ${parsed.venue}` : ''}`;
        const score = matchScore(q, `${name} ${parsed.venue}`, `${parsed.code} ${row.day}`);
        if (score > 0) {
          hits.push({
            id: `tt:${row.day}:${i}:${parsed.code}`,
            category: 'classes',
            title: name,
            subtitle: sub,
            badge: parsed.venue || row.day.slice(0, 3),
            route: '/timetable',
            score: score - 5,
          });
        }
      }
    }
  }

  if (category === 'all' || category === 'mess') {
    const menu = todaysMenu(sources.now ?? Date.now());
    for (const entry of menu.entries) {
      for (const dish of entry.dishes) {
        const score = matchScore(q, dish, entry.name);
        if (score > 0) {
          hits.push({
            id: `mess:${entry.name}:${dish}`,
            category: 'mess',
            title: dish,
            subtitle: `South Mess · ${entry.name} (${entry.time})`,
            badge: entry.name,
            route: '/mess',
            score: score - 8,
          });
        }
      }
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 30);
}
