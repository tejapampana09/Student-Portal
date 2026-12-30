import type { AttendanceSubject, TodayRecord } from '@/portal/types';
import type { AttendanceShape } from '../types';

const normalize = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function toAttendanceShape(raw: AttendanceSubject): AttendanceShape {
  return {
    subject_code: raw.subject_code ?? '',
    subject_name: raw.subject_name ?? '',
    attended: Number(raw.present) || 0,
    conducted: Number(raw.classes_conducted) || 0,
    od_ml_percentage: Number(raw.od_ml_percentage) || 0,
    percentage: Number(raw.attendance_percentage) || 0,
    absent: Number(raw.absent) || 0,
  };
}

export function findMatchingSubject(itemSubject: string, subjects: AttendanceShape[]): AttendanceShape | undefined {
  if (!itemSubject) return undefined;
  const normItem = normalize(itemSubject);

  for (const s of subjects) {
    const normCode = normalize(s.subject_code);
    if (normCode && (normItem.includes(normCode) || normCode.includes(normItem))) return s;
  }

  for (const s of subjects) {
    const normName = normalize(s.subject_name);
    if (normName.length > 3 && (normItem.includes(normName) || normName.includes(normItem))) return s;
  }

  const numbers = itemSubject.match(/\d{3,4}/g);
  if (numbers) {
    for (const s of subjects) {
      if (numbers.some(num => s.subject_code.includes(num))) return s;
    }
  }

  return undefined;
}

export function countTodayAttendance(records: Pick<TodayRecord, 'subject' | 'status'>[], subjects: AttendanceShape[]): Map<string, { p: number; a: number }> {
  const counts = new Map<string, { p: number; a: number }>();
  records.forEach(item => {
    const matched = findMatchingSubject(item.subject, subjects);
    if (!matched) return;
    const curr = counts.get(matched.subject_code) || { p: 0, a: 0 };
    const status = item.status.toUpperCase();
    if (status === 'P') curr.p += 1;
    else if (status === 'A') curr.a += 1;
    counts.set(matched.subject_code, curr);
  });
  return counts;
}

export function withClasses(subject: AttendanceSubject, present: number, absent: number): AttendanceSubject {
  const attended = (Number(subject.present) || 0) + present;
  const conducted = (Number(subject.classes_conducted) || 0) + present + absent;
  const odMl = (Number(subject.od_ml_percentage) || 0) / 100;
  const share = conducted === 0 ? 0 : attended / conducted;
  return { ...subject, present: String(attended), absent: String((Number(subject.absent) || 0) + absent), classes_conducted: String(conducted), present_percentage: (share * 100).toFixed(2), attendance_percentage: conducted === 0 ? '0.00' : ((share + odMl) * 100).toFixed(2) };
}