import type { AttendanceSubject } from '@/portal/types';

export interface CardPlan {
  bunks: number;
  attends: number;
  odMl: number;
}

export interface CardFigures {
  present: number;
  absent: number;
  total: number;
  percentage: number;
  canSkip: number;
  needed: number;
}

export function planSubject(subject: AttendanceSubject, plan: CardPlan): CardFigures {
  const total = (Number(subject.classes_conducted) || 0) + plan.bunks + plan.attends;
  const present = (Number(subject.present) || 0) + plan.attends;
  const rate = (Number(subject.od_ml_percentage) || 0) / 100;
  const counted = Math.min(total, present + rate * total + plan.odMl);
  const percentage = total === 0 ? 0 : (counted / total) * 100;
  const canSkip = Math.max(0, Math.floor((0.25 * total - (total - counted)) / 0.75 + 1e-9));
  const needed = percentage >= 75 || total === 0 ? 0 : Math.max(0, Math.ceil((0.75 * total - counted) / (0.25 + rate) - 1e-9));
  return { present, absent: total - present, total, percentage, canSkip, needed };
}