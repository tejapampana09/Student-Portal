import type { Subject as PortalSubject } from '@/portal/types';

export interface CalculatorSubject {
  id: string;
  name: string;
  credits: number;
  grade: string;
}

const GRADE_ORDER = ['F', 'P', 'C', 'B', 'B+', 'A', 'A+', 'O'];

export function gradeColor(grade: string): { bg: string; border: string; text: string } {
  if (['O', 'A+', 'A'].includes(grade)) return { bg: '#F0FDF4', border: '#BBF7D0', text: '#16A34A' };
  if (['B+', 'B', 'C'].includes(grade)) return { bg: '#FEFCE8', border: '#FDE68A', text: '#CA8A04' };
  return { bg: '#FEF2F2', border: '#FECACA', text: '#DC2626' };
}

export function moveGrade(grade: string, delta: number): string {
  const index = GRADE_ORDER.indexOf(grade);
  return index === -1 ? 'A' : GRADE_ORDER[Math.min(GRADE_ORDER.length - 1, Math.max(0, index + delta))];
}

export function toCalculatorSubjects(list: PortalSubject[]): CalculatorSubject[] {
  return list.map(s => ({ id: s.code, name: s.name, credits: Number(s.credit) || 0, grade: '' }));
}