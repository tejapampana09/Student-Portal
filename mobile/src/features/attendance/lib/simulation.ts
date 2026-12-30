import { parsePeriod } from '@/portal/period';
import type { TimetableDay } from '@/portal/types';
import { getDayNameFromDate } from '@/shared/lib/dates';
import type { AttendanceShape, DayClassSlot, SimulationDayStatus, SimulationSummary, SubjectSimulationResult } from '../types';

export function getClassesForDay(timetable: TimetableDay[], dayName: string): DayClassSlot[] {
  if (!timetable || !dayName) return [];
  const dayData = timetable.find(t => t.day.trim().toLowerCase() === dayName.trim().toLowerCase());
  if (!dayData?.subjects) return [];
  const slots: DayClassSlot[] = [];
  dayData.subjects.forEach((subj, slotIndex) => {
    const { code } = parsePeriod(subj);
    if (code) slots.push({ slotIndex, code });
  });
  return slots;
}

export function calculateSimulatedSubject(subject: AttendanceShape, additionalAbsents: number, additionalPresents: number = 0): SubjectSimulationResult {
  const simulatedAttended = subject.attended + additionalPresents;
  const simulatedConducted = subject.conducted + additionalAbsents + additionalPresents;
  const odMlRate = subject.od_ml_percentage / 100;
  const totalEffectiveAttended = simulatedAttended + odMlRate * simulatedConducted;
  const rawPct = simulatedConducted === 0 ? 0 : (totalEffectiveAttended / simulatedConducted) * 100;
  const simulatedPercentage = Number(rawPct.toFixed(2));

  const remaining = Math.floor((0.25 * simulatedConducted - (simulatedConducted - totalEffectiveAttended)) / 0.75);

  let classesNeeded = 0;
  if (simulatedPercentage < 75 && simulatedConducted > 0) {
    const needed = Math.ceil((0.75 * simulatedConducted - totalEffectiveAttended) / (0.25 + odMlRate));
    classesNeeded = needed > 0 ? needed : 0;
  }

  return {
    subject_code: subject.subject_code,
    subject_name: subject.subject_name || subject.subject_code,
    originalAttended: subject.attended,
    originalConducted: subject.conducted,
    originalPercentage: subject.percentage,
    simulatedAttended,
    simulatedConducted,
    simulatedPercentage,
    missedClasses: additionalAbsents,
    attendedClasses: additionalPresents,
    percentageDiff: Number((simulatedPercentage - subject.percentage).toFixed(2)),
    classesNeeded,
    remainingBunks: remaining > 0 ? remaining : 0,
    status: simulatedPercentage < 75 ? 'danger' : simulatedPercentage <= 80 ? 'warning' : 'safe',
  };
}

export function calculateAbsenceSimulation(attendance: AttendanceShape[], timetable: TimetableDay[], dateStatusMap: Record<string, SimulationDayStatus>): SimulationSummary {
  const missed = new Map<string, number>();
  const attended = new Map<string, number>();

  Object.entries(dateStatusMap).forEach(([date, status]) => {
    getClassesForDay(timetable, getDayNameFromDate(date)).forEach(({ code }) => {
      const target = status === 'present' ? attended : missed;
      target.set(code, (target.get(code) || 0) + 1);
    });
  });

  let totalMissedClasses = 0;
  let totalAttendedClasses = 0;
  const subjects = attendance.map(sub => {
    const m = missed.get(sub.subject_code) || 0;
    const a = attended.get(sub.subject_code) || 0;
    totalMissedClasses += m;
    totalAttendedClasses += a;
    return calculateSimulatedSubject(sub, m, a);
  });

  return { totalMissedClasses, totalAttendedClasses, subjects };
}