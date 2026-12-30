export const GRADE_POINTS: Record<string, number> = {
  O: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  C: 5,
  P: 4,
  F: 0,
};

const ROMAN: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  X: 10,
  XI: 11,
  XII: 12,
  XIII: 13,
  XIV: 14,
  XV: 15,
  XVI: 16,
  XVII: 17,
  XVIII: 18,
  XIX: 19,
  XX: 20,
};

export interface CreditTotals {
  credits: number;
  gradePoints: number;
}

export interface ResultRow {
  semester: string;
  credit: string;
  grade_points: string;
}

export interface GradedSubject {
  credits: number | string;
  grade: string;
}

export function parseSemesterNumber(value: string): number {
  const key = (value || '').trim().split(/\s+/)[0].toUpperCase();
  const numeric = Number(key);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : ROMAN[key] || 0;
}

export function roundToTwoDecimals(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  return (Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2);
}

export function resultTotals(rows: ResultRow[], beforeSemester?: number): CreditTotals {
  return rows.reduce<CreditTotals>(
    (totals, row) => {
      const credits = Number(row.credit);
      const points = Number(row.grade_points);
      const sem = parseSemesterNumber(row.semester);
      if (
        (beforeSemester === undefined || sem < beforeSemester) &&
        Number.isFinite(credits) &&
        credits > 0 &&
        row.grade_points.trim() !== '' &&
        Number.isFinite(points)
      ) {
        totals.credits += credits;
        totals.gradePoints += credits * points;
      }
      return totals;
    },
    { credits: 0, gradePoints: 0 },
  );
}

export function subjectTotals(subjects: GradedSubject[]): CreditTotals {
  return subjects.reduce<CreditTotals>(
    (totals, s) => {
      const credits = Number(s.credits);
      if (s.grade in GRADE_POINTS && Number.isFinite(credits) && credits > 0) {
        totals.credits += credits;
        totals.gradePoints += GRADE_POINTS[s.grade] * credits;
      }
      return totals;
    },
    { credits: 0, gradePoints: 0 },
  );
}

export function gpaFromTotals(totals: CreditTotals): string | null {
  return totals.credits > 0 ? roundToTwoDecimals(totals.gradePoints / totals.credits) : null;
}
