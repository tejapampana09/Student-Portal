import type { AttendanceSubject, Profile, Results, SubjectMarks } from '@/portal/types';

export interface WrappedSubjectHighlight {
  code: string;
  name: string;
  pct: number;
  present: number;
  conducted: number;
  absent: number;
  odMl: number;
}

export interface WrappedInternalHighlight {
  code: string;
  name: string;
  obtained: number;
  max: number;
  pct: number;
}

export interface WrappedStats {
  studentName: string;
  firstName: string;
  semesterLabel: string;
  registerNo: string;
  subjectCount: number;
  totalConducted: number;
  totalPresent: number;
  totalAbsent: number;
  totalOdMl: number;
  estimatedHours: number;
  overallPct: number;
  safeCount: number;
  atRiskCount: number;
  bestSubject: WrappedSubjectHighlight | null;
  closestShave: WrappedSubjectHighlight | null;
  closestShaveIsRisk: boolean;
  topBunked: WrappedSubjectHighlight | null;
  cgpa: string | null;
  bestInternal: WrappedInternalHighlight | null;
  archetype: {
    label: string;
    tagline: string;
  };
}

function toNum(raw: string | undefined): number {
  const n = parseFloat(String(raw ?? ''));
  return Number.isFinite(n) ? n : 0;
}

function shortName(name: string, maxLen = 28): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1).trimEnd()}…` : clean;
}

function computeArchetype(overallPct: number, totalAbsent: number, totalConducted: number): { label: string; tagline: string } {
  if (!totalConducted) {
    return { label: 'FRESH START', tagline: 'Sync attendance to unlock your full story' };
  }
  if (overallPct >= 92) {
    return { label: 'FRONT BENCH LEGEND', tagline: 'Professors check if you are okay when you miss one' };
  }
  if (overallPct >= 82) {
    return { label: 'SAFE ZONE ARCHITECT', tagline: 'Master of calculated presence and chill weekends' };
  }
  if (overallPct >= 75) {
    return { label: 'BORDERLINE STRATEGIST', tagline: 'Living life on the thrilling edge of 75%' };
  }
  if (totalAbsent > 0) {
    return { label: 'COMEBACK ARC LOADING', tagline: 'Time to lock in and flip the streak next week' };
  }
  return { label: 'CAMPUS EXPLORER', tagline: 'Making memories on and off the timetable' };
}

export function buildWrappedStats({
  attendance,
  marks,
  results,
  profile,
}: {
  attendance?: AttendanceSubject[];
  marks?: SubjectMarks[];
  results?: Results;
  profile?: Profile;
}): WrappedStats {
  const studentName = (profile?.studentName ?? 'Student').trim() || 'Student';
  const firstName = studentName.split(/\s+/)[0] || 'Student';
  const semesterLabel = profile?.semester?.trim() || 'This Semester';
  const registerNo = profile?.registerNo?.trim() || 'SRMAP';

  const parsed: WrappedSubjectHighlight[] = (attendance ?? [])
    .map(row => {
      const conducted = Math.round(toNum(row.classes_conducted));
      const pct = toNum(row.attendance_percentage);
      const present = row.present !== undefined && row.present !== ''
        ? Math.round(toNum(row.present))
        : Math.round((pct * conducted) / 100);
      const absent = row.absent !== undefined && row.absent !== ''
        ? Math.round(toNum(row.absent))
        : Math.max(0, conducted - present);
      const odMl = Math.round(toNum(row.od_ml_taken));
      return {
        code: row.subject_code,
        name: shortName(row.subject_name || row.subject_code),
        pct: Number(pct.toFixed(1)),
        present,
        conducted,
        absent,
        odMl,
      };
    })
    .filter(s => s.conducted > 0);

  const totalConducted = parsed.reduce((sum, s) => sum + s.conducted, 0);
  const totalPresent = parsed.reduce((sum, s) => sum + s.present, 0);
  const totalAbsent = parsed.reduce((sum, s) => sum + s.absent, 0);
  const totalOdMl = parsed.reduce((sum, s) => sum + s.odMl, 0);
  const estimatedHours = Math.round(((totalPresent + totalOdMl) * 50) / 60);
  const overallPct = totalConducted > 0
    ? Number((((totalPresent + totalOdMl) / totalConducted) * 100).toFixed(1))
    : 0;
  const clampedOverallPct = Math.min(100, overallPct);

  const safeCount = parsed.filter(s => s.pct >= 75).length;
  const atRiskCount = parsed.length - safeCount;

  const sortedDesc = [...parsed].sort((a, b) => b.pct - a.pct || b.present - a.present);
  const bestSubject = sortedDesc[0] ?? null;

  const above75 = parsed.filter(s => s.pct >= 75).sort((a, b) => a.pct - b.pct);
  const below75 = parsed.filter(s => s.pct < 75).sort((a, b) => a.pct - b.pct);
  const closestShave = above75[0] ?? below75[0] ?? null;
  const closestShaveIsRisk = closestShave ? closestShave.pct < 75 : false;

  const sortedBunks = [...parsed].sort((a, b) => b.absent - a.absent);
  const topBunked = sortedBunks[0] && sortedBunks[0].absent > 0 ? sortedBunks[0] : null;

  const internalList: WrappedInternalHighlight[] = (marks ?? [])
    .map(item => {
      const obtained = toNum(item.marks_obtained);
      const max = toNum(item.max_marks);
      return {
        code: item.subject_code,
        name: shortName(item.subject_name || item.subject_code),
        obtained: Number(obtained.toFixed(1)),
        max: Number(max.toFixed(1)),
        pct: max > 0 ? Number(((obtained / max) * 100).toFixed(1)) : 0,
      };
    })
    .filter(item => item.max > 0)
    .sort((a, b) => b.pct - a.pct || b.obtained - a.obtained);

  const cgpaRaw = results?.cgpa?.trim();
  const cgpa = cgpaRaw && cgpaRaw !== '0' && cgpaRaw !== '—' ? cgpaRaw : null;

  return {
    studentName,
    firstName,
    semesterLabel,
    registerNo,
    subjectCount: parsed.length,
    totalConducted,
    totalPresent,
    totalAbsent,
    totalOdMl,
    estimatedHours,
    overallPct: clampedOverallPct,
    safeCount,
    atRiskCount,
    bestSubject,
    closestShave,
    closestShaveIsRisk,
    topBunked,
    cgpa,
    bestInternal: internalList[0] ?? null,
    archetype: computeArchetype(clampedOverallPct, totalAbsent, totalConducted),
  };
}
